import { ONLINE_PAYMENTS_ENABLED } from "@/lib/payments-flag";
import { db } from "@/lib/db";
import { BudgetStatus, DuesStatus, ExpenseStatus, TransactionType, DonationStatus, Prisma } from '@/generated/prisma';
import stripe from "@/lib/stripe";
import { sendEmail } from '@/lib/mail';

// Reusable user select fields to follow DRY principle
const userSelectFields = {
  id: true,
  name: true,
  email: true,
  image: true,
} as const;

// Waived dues are settled, but no money came in, so go by status and not by date
export const DUES_COLLECTED = { status: DuesStatus.PAID };
export const DUES_OWED = { status: { in: [DuesStatus.PENDING, DuesStatus.OVERDUE] } };

type DateRange = { from: Date; to: Date };

/** Keeps the ledger row for one due in step with the due itself */
async function syncDuesLedger(
  tx: Prisma.TransactionClient,
  payment: {
    id: string;
    amount: number;
    status: DuesStatus;
    paidAt: Date | null;
    chapterId: string;
    user: { name: string | null; email: string | null };
  },
  notes?: string
) {
  if (payment.status !== DuesStatus.PAID) {
    await tx.transaction.deleteMany({ where: { duesPaymentId: payment.id } });
    return;
  }
  await tx.transaction.upsert({
    where: { duesPaymentId: payment.id },
    update: { amount: payment.amount, processedAt: payment.paidAt },
    create: {
      amount: payment.amount,
      type: TransactionType.DUES_PAYMENT,
      description: `Dues payment from ${payment.user.name ?? payment.user.email}${notes ? ` - ${notes}` : ""}`,
      processedAt: payment.paidAt,
      chapterId: payment.chapterId,
      duesPaymentId: payment.id,
    },
  });
}

/** Keeps the ledger row for one expense in step with the expense itself */
async function syncExpenseLedger(
  tx: Prisma.TransactionClient,
  expense: {
    id: string;
    title: string;
    amount: number;
    status: ExpenseStatus;
    paidAt: Date | null;
    chapterId: string;
  }
) {
  if (expense.status !== ExpenseStatus.PAID) {
    await tx.transaction.deleteMany({ where: { expenseId: expense.id } });
    return;
  }
  const row = {
    amount: -expense.amount, // Negative amount for outgoing expense
    description: `Expense payment: ${expense.title}`,
    processedAt: expense.paidAt,
  };
  await tx.transaction.upsert({
    where: { expenseId: expense.id },
    update: row,
    create: { ...row, type: TransactionType.EXPENSE, chapterId: expense.chapterId, expenseId: expense.id },
  });
}

/** Money in and money out, for all time or between two dates */
async function getIncomeAndExpenses(chapterId: string, range?: DateRange) {
  const between = range && { gte: range.from, lte: range.to };
  const [dues, donations, expenses] = await Promise.all([
    db.duesPayment.aggregate({
      where: { chapterId, ...DUES_COLLECTED, ...(between && { paidAt: between }) },
      _sum: { amount: true },
      _count: true,
    }),
    db.donation.aggregate({
      where: { chapterId, status: "COMPLETED", ...(between && { completedAt: between }) },
      _sum: { amount: true },
      _count: true,
    }),
    db.expense.aggregate({
      where: { chapterId, status: "PAID", ...(between && { paidAt: between }) },
      _sum: { amount: true },
      _count: true,
    }),
  ]);
  const totalDonations = donations._sum.amount || 0;
  const income = (dues._sum.amount || 0) + totalDonations;
  const spent = expenses._sum.amount || 0;
  return {
    income,
    incomeCount: dues._count + donations._count,
    expenses: spent,
    expensesCount: expenses._count,
    balance: income - spent,
    totalDonations,
  };
}

/**
 * Finance Service
 * Handles all finance-related operations with multi-tenant support
 */
export const financeService = {
  /**
   * Budget Management
   */
  getBudgets: async (chapterId: string, status?: BudgetStatus) => {
    return db.budget.findMany({
      where: { chapterId, status },
      orderBy: { startDate: "desc" },
    });
  },

  getBudget: async (budgetId: string, chapterId: string) => {
    return db.budget.findFirst({
      where: { 
        id: budgetId,
        chapterId // Ensure tenant isolation
      },
      include: {
        expenses: { orderBy: { submittedAt: "desc" } },
      },
    });
  },

  createBudget: async (data: {
    name: string;
    description?: string | null;
    startDate: Date;
    endDate: Date;
    amount: number;
    status?: BudgetStatus;
    chapterId: string;
  }) => {
    return db.budget.create({
      data
    });
  },

  updateBudget: async (
    budgetId: string,
    chapterId: string,
    data: {
      name?: string;
      description?: string | null;
      startDate?: Date;
      endDate?: Date;
      amount?: number;
      status?: BudgetStatus;
    }
  ) => {
    return db.budget.update({
      where: {
        id: budgetId,
        chapterId, // Ensure tenant isolation
      },
      data,
    });
  },

  deleteBudget: async (budgetId: string, chapterId: string) => {
    return db.budget.delete({
      where: {
        id: budgetId,
        chapterId, // Ensure tenant isolation
      },
    });
  },

  /**
   * Expense Management
   */
  getExpenses: async (chapterId: string) => {
    return db.expense.findMany({
      where: { chapterId },
      orderBy: { submittedAt: "desc" },
      include: {
        submittedBy: {
          select: userSelectFields,
        },
        approvedBy: {
          select: userSelectFields,
        },
        budget: true,
      },
    });
  },

  getExpense: async (expenseId: string, chapterId: string) => {
    return db.expense.findFirst({
      where: { 
        id: expenseId,
        chapterId, // Ensure tenant isolation
      },
      include: {
        submittedBy: {
          select: userSelectFields,
        },
        approvedBy: {
          select: userSelectFields,
        },
        budget: true,
      },
    });
  },

  createExpense: async (data: {
    title: string;
    description?: string | null;
    amount: number;
    receiptUrl?: string | null;
    status?: ExpenseStatus;
    chapterId: string;
    budgetId?: string | null;
    submittedById: string;
  }) => {
    return db.expense.create({
      data,
      include: {
        submittedBy: {
          select: userSelectFields,
        },
        budget: true,
      },
    });
  },

  updateExpense: async (
    expenseId: string,
    chapterId: string,
    data: {
      title?: string;
      description?: string | null;
      amount?: number;
      receiptUrl?: string | null;
      status?: ExpenseStatus;
      budgetId?: string | null;
      approvedById?: string | null;
      approvedAt?: Date | null;
      paidAt?: Date | null;
    }
  ) => {
    return db.$transaction(async (tx) => {
      const expense = await tx.expense.update({
        where: {
          id: expenseId,
          chapterId, // Ensure tenant isolation
        },
        data,
        include: {
          submittedBy: {
            select: userSelectFields,
          },
        },
      });
      await syncExpenseLedger(tx, expense);
      return expense;
    });
  },

  deleteExpense: async (expenseId: string, chapterId: string) => {
    return db.$transaction(async (tx) => {
      await tx.transaction.deleteMany({ where: { expenseId, chapterId } });
      return tx.expense.delete({
        where: {
          id: expenseId,
          chapterId, // Ensure tenant isolation
        },
      });
    });
  },

  /**
   * Dues Management
   */
  getDuesPayments: async (chapterId: string) => {
    return db.duesPayment.findMany({
      where: { chapterId },
      orderBy: { dueDate: "desc" },
      include: {
        user: {
          select: userSelectFields,
        },
        duesPlan: { select: { name: true } },
      },
    });
  },

  getUserDuesPayments: async (userId: string, chapterId: string) => {
    return db.duesPayment.findMany({
      where: {
        userId,
        chapterId, // Ensure tenant isolation
      },
      orderBy: { dueDate: "desc" },
      include: { duesPlan: { select: { name: true } } },
    });
  },

  getDuesPayment: async (duesPaymentId: string, chapterId: string) => {
    return db.duesPayment.findFirst({
      where: {
        id: duesPaymentId,
        chapterId, // Ensure tenant isolation
      },
      include: {
        user: {
          select: userSelectFields,
        },
      },
    });
  },

  createDuesPayment: async (data: {
    amount: number;
    dueDate: Date;
    chapterId: string;
    userId: string;
    duesPlanId: string;
  }) => {
    return db.duesPayment.create({
      data,
      include: {
        user: {
          select: userSelectFields,
        },
      },
    });
  },

  // Create dues payments in bulk for multiple members
  createBulkDuesPayments: async (data: {
    amount: number;
    dueDate: Date;
    chapterId: string;
    memberIds: string[];
    duesPlanId: string;
  }) => {
    const { amount, dueDate, chapterId, memberIds, duesPlanId } = data;
    
    const duesPayments = await db.$transaction(
      memberIds.map((userId) => 
        db.duesPayment.create({
          data: {
            amount,
            dueDate,
            chapterId,
            userId,
            duesPlanId,
          },
        })
      )
    );
    
    return duesPayments;
  },

  updateDuesPayment: async (
    duesPaymentId: string,
    chapterId: string,
    data: {
      amount?: number;
      dueDate?: Date;
      paidAt?: Date | null;
      stripePaymentId?: string | null;
      stripeInvoiceId?: string | null;
    }
  ) => {
    return db.$transaction(async (tx) => {
      const duesPayment = await tx.duesPayment.update({
        where: {
          id: duesPaymentId,
          chapterId, // Ensure tenant isolation
        },
        data: { ...data, ...(data.paidAt && { status: DuesStatus.PAID }) },
        include: {
          user: {
            select: userSelectFields,
          },
        },
      });
      await syncDuesLedger(tx, duesPayment);
      return duesPayment;
    });
  },

  // Mark dues paid, waived or owed again. Only paid dues have a payment date
  // and a ledger row.
  setDuesStatus: async (
    duesPaymentId: string,
    chapterId: string,
    status: DuesStatus,
    notes?: string
  ) => {
    return db.$transaction(async (tx) => {
      const payment = await tx.duesPayment.findFirst({
        where: { id: duesPaymentId, chapterId },
      });
      if (!payment) return null;

      const alreadyPaid = payment.status === DuesStatus.PAID ? payment.paidAt : null;
      const updated = await tx.duesPayment.update({
        where: { id: duesPaymentId, chapterId },
        data: {
          status,
          paidAt: status === DuesStatus.PAID ? (alreadyPaid ?? new Date()) : null,
          ...(notes && { notes: payment.notes ? `${payment.notes}\n\n${notes}` : notes }),
        },
        include: {
          user: {
            select: userSelectFields,
          },
        },
      });
      await syncDuesLedger(tx, updated, notes);
      return updated;
    });
  },

  // Give members a due. Anyone who already has this plan for the same day is
  // skipped, so a double click can't bill them twice.
  assignDues: async (data: {
    duesPlanId: string;
    chapterId: string;
    userIds: string[];
    amount: number;
    dueDate: Date;
    notes?: string | null;
  }) => {
    const { duesPlanId, chapterId, userIds, amount, dueDate, notes } = data;
    const dayStart = new Date(dueDate);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    return db.$transaction(async (tx) => {
      // One assignment per plan at a time
      await tx.$queryRaw`SELECT "id" FROM "DuesPlan" WHERE "id" = ${duesPlanId} FOR UPDATE`;
      const existing = await tx.duesPayment.findMany({
        where: {
          chapterId,
          duesPlanId,
          userId: { in: userIds },
          dueDate: { gte: dayStart, lt: dayEnd },
        },
        select: { userId: true },
      });
      const alreadyAssigned = new Set(existing.map((payment) => payment.userId));
      const duesPayments = await tx.duesPayment.createManyAndReturn({
        data: userIds
          .filter((userId) => !alreadyAssigned.has(userId))
          .map((userId) => ({ amount, dueDate, notes: notes || null, chapterId, userId, duesPlanId })),
      });
      return { duesPayments, skipped: alreadyAssigned.size };
    });
  },

  deleteDuesPayment: async (duesPaymentId: string, chapterId: string) => {
    return db.$transaction(async (tx) => {
      await tx.transaction.deleteMany({ where: { duesPaymentId, chapterId } });
      return tx.duesPayment.delete({
        where: {
          id: duesPaymentId,
          chapterId, // Ensure tenant isolation
        },
      });
    });
  },

  /**
   * Stripe Payment Processing
   */
  createStripeCheckoutSession: async (duesPaymentId: string, chapterId: string) => {
    if (!ONLINE_PAYMENTS_ENABLED) {
      throw new Error("Online payments are turned off right now.");
    }

    // Get the dues payment
    const duesPayment = await db.duesPayment.findFirst({
      where: {
        id: duesPaymentId,
        chapterId, // Ensure tenant isolation
      },
      include: {
        user: true,
        chapter: true,
      },
    });

    if (!duesPayment) {
      throw new Error("Dues payment not found");
    }

    // Make sure the chapter has a Stripe customer ID
    if (!duesPayment.chapter.stripeCustomerId) {
      throw new Error("Chapter is not set up for payments");
    }

    // Create a Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      customer_email: duesPayment.user.email ?? undefined,
      metadata: {
        duesPaymentId: duesPayment.id,
        chapterId: duesPayment.chapterId,
        userId: duesPayment.userId,
      },
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `${duesPayment.chapter.name} - Member Dues`,
              description: `Due date: ${duesPayment.dueDate.toLocaleDateString()}`,
            },
            unit_amount: Math.round(duesPayment.amount * 100), // Convert to cents
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${process.env.NEXT_PUBLIC_BASE_URL}/${duesPayment.chapter.slug}/admin/finance/dues/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_BASE_URL}/${duesPayment.chapter.slug}/admin/finance/dues`,
    });

    return { sessionId: session.id, url: session.url };
  },

  // Process successful Stripe payment webhook
  processStripePayment: async (sessionId: string) => {
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["payment_intent"],
    });

    if (!session.metadata?.duesPaymentId || !session.metadata?.chapterId) {
      throw new Error("Missing metadata in Stripe session");
    }

    const { duesPaymentId, chapterId } = session.metadata;
    const paymentIntentId = typeof session.payment_intent === 'string' 
      ? session.payment_intent 
      : session.payment_intent?.id;

    if (!paymentIntentId) {
      throw new Error("Payment intent not found");
    }

    // Update dues payment
    return financeService.updateDuesPayment(duesPaymentId, chapterId, {
      paidAt: new Date(),
      stripePaymentId: paymentIntentId,
    });
  },

  /**
   * Transaction Management
   */
  getTransactions: async (
    chapterId: string,
    filters?: {
      startDate?: Date;
      endDate?: Date;
      type?: TransactionType;
    }
  ) => {
    const { startDate, endDate, type } = filters || {};
    
    return db.transaction.findMany({
      where: {
        chapterId,
        ...(startDate && { createdAt: { gte: startDate } }),
        ...(endDate && { createdAt: { lte: endDate } }),
        ...(type && { type }),
      },
      orderBy: { createdAt: "desc" },
      include: {
        expense: true,
        duesPayment: {
          include: {
            user: {
              select: userSelectFields,
            },
          },
        },
        donation: {
          include: {
            campaign: {
              select: {
                id: true,
                title: true,
                type: true,
              },
            },
          },
        },
      },
    });
  },

  createTransaction: async (data: {
    amount: number;
    type: TransactionType;
    description?: string | null;
    metadata?: Prisma.InputJsonValue | null;
    chapterId: string;
    expenseId?: string | null;
    duesPaymentId?: string | null;
    donationId?: string | null;
    processedAt?: Date | null;
  }) => {
    // Handle JSON null values correctly for Prisma
    const processedData = {
      ...data,
      // Convert null to Prisma.JsonNull for the metadata field
      metadata: data.metadata === null ? Prisma.JsonNull : data.metadata
    };
    
    return db.transaction.create({
      data: processedData,
    });
  },

  /**
   * Finance Dashboard / Summary
   */
  getFinanceSummary: async (chapterId: string) => {
    const totals = await getIncomeAndExpenses(chapterId);

    // Get unpaid dues
    const unpaidDuesResult = await db.duesPayment.aggregate({
      where: {
        chapterId,
        ...DUES_OWED,
      },
      _sum: { amount: true },
      _count: true,
    });

    // Get pending expenses
    const pendingExpensesResult = await db.expense.aggregate({
      where: {
        chapterId,
        status: "PENDING",
      },
      _sum: { amount: true },
      _count: true,
    });

    // Get active budgets
    const activeBudgetsCount = await db.budget.count({
      where: {
        chapterId,
        status: "ACTIVE",
      },
    });

    return {
      totalIncome: totals.income,
      totalExpenses: totals.expenses,
      balance: totals.balance,
      totalDonations: totals.totalDonations,
      unpaidDues: {
        amount: unpaidDuesResult._sum.amount || 0,
        count: unpaidDuesResult._count,
      },
      pendingExpenses: {
        amount: pendingExpensesResult._sum.amount || 0,
        count: pendingExpensesResult._count,
      },
      activeBudgetsCount,
    };
  },

  getIncomeAndExpenses,

  getExpenseStats: async (chapterId: string) => {
    const [groups, recentExpenses] = await Promise.all([
      db.expense.groupBy({
        by: ["status"],
        where: { chapterId },
        _sum: { amount: true },
        _count: true,
      }),
      db.expense.findMany({
        where: { chapterId },
        orderBy: { submittedAt: "desc" },
        take: 5,
        include: { submittedBy: { select: userSelectFields } },
      }),
    ]);
    const amount = (status: ExpenseStatus) => groups.find((g) => g.status === status)?._sum.amount || 0;
    const count = (status: ExpenseStatus) => groups.find((g) => g.status === status)?._count || 0;
    return {
      totalExpenses: amount("PAID"),
      totalExpensesCount: count("PAID"),
      pendingAmount: amount("PENDING"),
      pendingCount: count("PENDING"),
      statusCounts: {
        PENDING: count("PENDING"),
        APPROVED: count("APPROVED"),
        PAID: count("PAID"),
        DENIED: count("DENIED"),
      },
      recentExpenses,
    };
  },

  // Add method to check if user can pay specific dues
  canUserPayDues: async (duesPaymentId: string, userId: string, chapterId: string) => {
    const duesPayment = await db.duesPayment.findFirst({
      where: {
        id: duesPaymentId,
        userId,
        chapterId,
      },
      include: {
        duesPlan: {
          include: {
            assignments: {
              where: {
                userId,
                isActive: true,
              },
            },
          },
        },
      },
    });
  
    if (!duesPayment) return false;
  
    // Allow payment if it's a manual assignment (no plan) or user has active assignment
    return !duesPayment.duesPlan || duesPayment.duesPlan.assignments.length > 0;
  },

  /**
   * Donation Management
   */
  getDonations: async (chapterId: string) => {
    return db.donation.findMany({
      where: { chapterId },
      include: {
        campaign: {
          select: {
            id: true,
            title: true,
            type: true,
          },
        },
        user: {
          select: userSelectFields,
        },
      },
      orderBy: { createdAt: "desc" },
    });
  },

  getDonation: async (donationId: string, chapterId: string) => {
    return db.donation.findFirst({
      where: {
        id: donationId,
        chapterId,
      },
      include: {
        campaign: {
          select: {
            id: true,
            title: true,
            type: true,
          },
        },
        user: {
          select: userSelectFields,
        },
      },
    });
  },

  updateDonation: async (
    donationId: string,
    chapterId: string,
    data: {
      status?: DonationStatus;
      completedAt?: Date | null;
      stripePaymentIntentId?: string | null;
      stripeSessionId?: string | null;
      stripeCheckoutUrl?: string | null;
    }
  ) => {
    const donation = await db.donation.update({
      where: {
        id: donationId,
        chapterId,
      },
      data,
      include: {
        campaign: true,
        chapter: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        user: {
          select: userSelectFields,
        },
      },
    });

    // Create a transaction record if the donation is completed
    if (data.status === "COMPLETED" && data.completedAt) {
      await db.transaction.create({
        data: {
          amount: donation.amount,
          type: TransactionType.DONATION,
          description: `Donation${donation.campaign ? ` for ${donation.campaign.title}` : ''} from ${donation.donorName || donation.donorEmail || 'Anonymous'}`,
          chapterId,
          donationId: donation.id,
          processedAt: data.completedAt,
        },
      });

      // Update campaign current amount if applicable
      if (donation.campaignId) {
        await db.donationCampaign.update({
          where: { id: donation.campaignId },
          data: {
            currentAmount: {
              increment: donation.amount,
            },
          },
        });
      }
    }

    return donation;
  },

  /**
   * Donation Stripe Processing
   */
  createDonationCheckoutSession: async (donationId: string, chapterId: string) => {
    if (!ONLINE_PAYMENTS_ENABLED) {
      throw new Error("Online payments are turned off right now.");
    }

    // Get the donation
    const donation = await db.donation.findFirst({
      where: {
        id: donationId,
        chapterId,
      },
      include: {
        campaign: true,
        chapter: true,
      },
    });

    if (!donation) {
      throw new Error("Donation not found");
    }

    // Create product name and description
    const productName = donation.campaign
      ? `${donation.campaign.title} - ${donation.chapter.name}`
      : `Donation to ${donation.chapter.name}`;
    
    const description = donation.campaign
      ? `Support ${donation.campaign.title}`
      : `General donation to ${donation.chapter.name}`;

    // Create a Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      customer_email: donation.donorEmail ?? undefined,
      metadata: {
        donationId: donation.id,
        chapterId: donation.chapterId,
        campaignId: donation.campaignId || '',
        type: 'donation',
      },
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: productName,
              description: description,
            },
            unit_amount: Math.round(donation.amount * 100), // Convert to cents
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${process.env.NEXT_PUBLIC_BASE_URL}/${donation.chapter.slug}/donate/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_BASE_URL}/${donation.chapter.slug}/donate`,
    });

    return { sessionId: session.id, url: session.url };
  },

  // Process successful donation payment webhook
  processDonationPayment: async (sessionId: string) => {
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["payment_intent"],
    });

    if (!session.metadata?.donationId || !session.metadata?.chapterId) {
      throw new Error("Missing metadata in Stripe session");
    }

    const { donationId, chapterId } = session.metadata;
    const paymentIntentId = typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;

    if (!paymentIntentId) {
      throw new Error("Payment intent not found");
    }

    // Update donation
    const updatedDonation = await financeService.updateDonation(donationId, chapterId, {
      status: "COMPLETED",
      completedAt: new Date(),
      stripePaymentIntentId: paymentIntentId,
    });

    // Send confirmation email to donor
    if (updatedDonation.donorEmail) {
      try {
        await sendEmail(
          updatedDonation.donorEmail,
          'donationConfirmation',
          {
            donorName: updatedDonation.donorName || 'Donor',
            amount: updatedDonation.amount,
            chapterName: updatedDonation.chapter?.name || 'Chapter',
            campaignTitle: updatedDonation.campaign?.title,
            // Note: Stripe receipt URL would need to be retrieved from payment intent if needed
          }
        );
        
        console.log(`Donation confirmation email sent to ${updatedDonation.donorEmail}`);
      } catch (emailError) {
        // Log email error but don't fail the donation processing
        console.error('Failed to send donation confirmation email:', emailError);
      }
    }

    return updatedDonation;
  },
};
