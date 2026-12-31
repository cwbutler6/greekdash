import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MockedFunction } from 'vitest';
import { financeService } from '@/lib/services/finance-service';
import { db } from '@/lib/db';
import { BudgetStatus, ExpenseStatus, TransactionType, DuesStatus } from '@/generated/prisma';

// Mock the database
vi.mock('@/lib/db', () => {
  const db = {
    budget: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findFirstOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    expense: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findFirstOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    transaction: {
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    duesPayment: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      aggregate: vi.fn(),
      createManyAndReturn: vi.fn(),
    },
    donation: { aggregate: vi.fn() },
    eventOrder: { aggregate: vi.fn() },
    duesPlan: { findUnique: vi.fn() },
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    changeRecord: { create: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  return { db };
});

// Mock Stripe
vi.mock('@/lib/stripe', () => ({
  default: {},
}));

// Type the mocked database properly
const mockDb = {
  budget: {
    findMany: vi.mocked(db.budget.findMany) as MockedFunction<typeof db.budget.findMany>,
    findFirst: vi.mocked(db.budget.findFirst) as MockedFunction<typeof db.budget.findFirst>,
    create: vi.mocked(db.budget.create) as MockedFunction<typeof db.budget.create>,
    update: vi.mocked(db.budget.update) as MockedFunction<typeof db.budget.update>,
    delete: vi.mocked(db.budget.delete) as MockedFunction<typeof db.budget.delete>,
  },
  expense: {
    findMany: vi.mocked(db.expense.findMany) as MockedFunction<typeof db.expense.findMany>,
    findFirst: vi.mocked(db.expense.findFirst) as MockedFunction<typeof db.expense.findFirst>,
    create: vi.mocked(db.expense.create) as MockedFunction<typeof db.expense.create>,
    update: vi.mocked(db.expense.update) as MockedFunction<typeof db.expense.update>,
    delete: vi.mocked(db.expense.delete) as MockedFunction<typeof db.expense.delete>,
  },
  transaction: {
    upsert: vi.mocked(db.transaction.upsert) as MockedFunction<typeof db.transaction.upsert>,
    deleteMany: vi.mocked(db.transaction.deleteMany) as MockedFunction<typeof db.transaction.deleteMany>,
  },
  duesPayment: {
    findMany: vi.mocked(db.duesPayment.findMany) as MockedFunction<typeof db.duesPayment.findMany>,
    findFirst: vi.mocked(db.duesPayment.findFirst) as MockedFunction<typeof db.duesPayment.findFirst>,
  },
};

describe('financeService', () => {
  const testChapterId = 'chapter-123';
  const testUserId = 'user-123';
  const actor = { userId: 'officer-1' };
  
  beforeEach(() => {
    vi.clearAllMocks();
    // Run the steps of a transaction against the same mocks
    vi.mocked(db.$transaction).mockImplementation(((run: (tx: typeof db) => unknown) => run(db)) as never);
    vi.mocked(db.user.findUnique).mockResolvedValue({ name: 'Dana Officer', email: 'dana@example.com' } as never);
    vi.mocked(db.user.findMany).mockResolvedValue([{ name: 'John Doe', email: 'john@example.com' }] as never);
    vi.mocked(db.duesPlan.findUnique).mockResolvedValue({ name: 'Fall Dues' } as never);
    const budget = { id: 'budget-1', chapterId: testChapterId, name: 'Old Budget', amount: 100 } as never;
    vi.mocked(db.budget.findFirstOrThrow).mockResolvedValue(budget);
    mockDb.budget.update.mockResolvedValue(budget);
    mockDb.budget.delete.mockResolvedValue(budget);
    vi.mocked(db.expense.findFirstOrThrow).mockResolvedValue({
      id: 'expense-1', title: 'Test Expense', amount: 150, status: ExpenseStatus.APPROVED,
    } as never);
  });

  /** What the change history says after the last change */
  const lastEntry = () => vi.mocked(db.changeRecord.create).mock.lastCall?.[0].data;

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('Budget Management', () => {
    describe('getBudgets', () => {
      it('should fetch budgets for a chapter ordered by start date', async () => {
        const mockBudgets = [
          { 
            id: '1', 
            name: 'Q1 Budget', 
            description: 'Q1 budget description',
            startDate: new Date('2024-01-01'),
            endDate: new Date('2024-03-31'),
            amount: 5000,
            status: BudgetStatus.ACTIVE,
            createdAt: new Date('2024-01-01'),
            updatedAt: new Date('2024-01-01'),
            chapterId: testChapterId
          },
          { 
            id: '2', 
            name: 'Q2 Budget', 
            description: 'Q2 budget description',
            startDate: new Date('2024-04-01'),
            endDate: new Date('2024-06-30'),
            amount: 7500,
            status: BudgetStatus.ACTIVE,
            createdAt: new Date('2024-04-01'),
            updatedAt: new Date('2024-04-01'),
            chapterId: testChapterId
          },
        ];
        
        mockDb.budget.findMany.mockResolvedValue(mockBudgets);
        
        const result = await financeService.getBudgets(testChapterId);
        
        expect(mockDb.budget.findMany).toHaveBeenCalledWith({
          where: { chapterId: testChapterId },
          orderBy: { startDate: 'desc' },
        });
        expect(result).toEqual(mockBudgets);
      });
    });

    describe('getBudget', () => {
      it('should fetch a specific budget with tenant isolation', async () => {
        const mockBudget = {
          id: 'budget-1',
          name: 'Test Budget',
          description: 'Test budget description',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-12-31'),
          amount: 10000,
          status: BudgetStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          chapterId: testChapterId,
          expenses: [],
        };
        
        mockDb.budget.findFirst.mockResolvedValue(mockBudget);
        
        const result = await financeService.getBudget('budget-1', testChapterId);
        
        expect(mockDb.budget.findFirst).toHaveBeenCalledWith({
          where: {
            id: 'budget-1',
            chapterId: testChapterId,
          },
          include: {
            expenses: { orderBy: { submittedAt: 'desc' } },
          },
        });
        expect(result).toEqual(mockBudget);
      });
    });

    describe('createBudget', () => {
      it('should create a new budget with valid data', async () => {
        const budgetData = {
          name: 'New Budget',
          description: 'Test budget description',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-12-31'),
          amount: 10000,
          status: BudgetStatus.ACTIVE,
          chapterId: testChapterId,
        };
        
        const mockCreatedBudget = { 
          id: 'budget-new', 
          ...budgetData,
          createdAt: new Date('2024-01-01'),
          updatedAt: new Date('2024-01-01')
        };
        mockDb.budget.create.mockResolvedValue(mockCreatedBudget);
        
        const result = await financeService.createBudget(budgetData, actor);
        
        expect(mockDb.budget.create).toHaveBeenCalledWith({
          data: budgetData,
        });
        expect(result).toEqual(mockCreatedBudget);
      });
    });

    describe('updateBudget', () => {
      it('should update budget with tenant isolation', async () => {
        const updateData = {
          name: 'Updated Budget',
          amount: 15000,
        };
        
        const mockUpdatedBudget = {
          id: 'budget-1',
          chapterId: testChapterId,
          description: 'Updated budget description',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-12-31'),
          status: BudgetStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...updateData,
        };
        
        mockDb.budget.update.mockResolvedValue(mockUpdatedBudget);
        
        const result = await financeService.updateBudget('budget-1', testChapterId, updateData, actor);
        
        expect(mockDb.budget.update).toHaveBeenCalledWith({
          where: {
            id: 'budget-1',
            chapterId: testChapterId,
          },
          data: updateData,
        });
        expect(result).toEqual(mockUpdatedBudget);
      });
    });

    describe('deleteBudget', () => {
      it('should delete budget with tenant isolation', async () => {
        const mockDeletedBudget = {
          id: 'budget-1',
          chapterId: testChapterId,
          name: 'Deleted Budget',
          description: 'Budget to be deleted',
          startDate: new Date('2024-01-01'),
          endDate: new Date('2024-12-31'),
          amount: 10000,
          status: BudgetStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mockDb.budget.delete.mockResolvedValue(mockDeletedBudget);
        
        const result = await financeService.deleteBudget('budget-1', testChapterId, actor);
        
        expect(mockDb.budget.delete).toHaveBeenCalledWith({
          where: {
            id: 'budget-1',
            chapterId: testChapterId,
          },
        });
        expect(result).toEqual(mockDeletedBudget);
      });
    });
  });

  describe('Expense Management', () => {
    describe('getExpenses', () => {
      it('should fetch expenses with user and budget details', async () => {
        const mockExpenses = [
          {
            id: 'expense-1',
            title: 'Office Supplies',
            description: 'Office supplies for chapter',
            amount: 150,
            status: ExpenseStatus.PENDING,
            chapterId: testChapterId,
            receiptUrl: 'https://example.com/receipt.pdf',
            submittedAt: new Date('2024-01-10'),
            approvedAt: null,
            paidAt: null,
            budgetId: null,
            submittedById: testUserId,
            approvedById: null,
            submittedBy: { id: testUserId, name: 'John Doe', email: 'john@example.com', image: null },
            approvedBy: null,
            budget: null,
          },
        ];
        
        mockDb.expense.findMany.mockResolvedValue(mockExpenses);
        
        const result = await financeService.getExpenses(testChapterId);
        
        expect(mockDb.expense.findMany).toHaveBeenCalledWith({
          where: { chapterId: testChapterId },
          orderBy: { submittedAt: 'desc' },
          include: {
            submittedBy: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
            approvedBy: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
            budget: true,
          },
        });
        expect(result).toEqual(mockExpenses);
      });
    });

    describe('createExpense', () => {
      it('should create a new expense with required fields', async () => {
        const expenseData = {
          title: 'New Expense',
          description: 'Test expense',
          amount: 200,
          receiptUrl: 'https://example.com/receipt.pdf',
          status: ExpenseStatus.PENDING,
          chapterId: testChapterId,
          budgetId: 'budget-1',
          submittedById: testUserId,
        };
        
        const mockCreatedExpense = {
          id: 'expense-new',
          ...expenseData,
          submittedAt: new Date('2024-01-10'),
          approvedAt: null,
          paidAt: null,
          approvedById: null,
          submittedBy: { id: testUserId, name: 'John Doe', email: 'john@example.com', image: null },
          budget: { id: 'budget-1', name: 'Test Budget' },
        };
        
        mockDb.expense.create.mockResolvedValue(mockCreatedExpense);
        
        const result = await financeService.createExpense(expenseData, actor);
        
        expect(mockDb.expense.create).toHaveBeenCalledWith({
          data: expenseData,
          include: {
            submittedBy: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
            budget: true,
          },
        });
        expect(result).toEqual(mockCreatedExpense);
      });
    });

    describe('updateExpense', () => {
      it('should update expense and create transaction when paid', async () => {
        const updateData = {
          status: ExpenseStatus.PAID,
          paidAt: new Date('2024-01-15'),
          approvedById: 'admin-123',
        };
        
        const mockExpense = {
          id: 'expense-1',
          title: 'Test Expense',
          description: 'Test expense description',
          amount: 150,
          status: ExpenseStatus.PAID,
          chapterId: testChapterId,
          receiptUrl: 'https://example.com/receipt.pdf',
          submittedAt: new Date('2024-01-10'),
          approvedAt: null,
          paidAt: updateData.paidAt,
          budgetId: null,
          submittedById: testUserId,
          approvedById: null,
          submittedBy: { id: testUserId, name: 'John Doe', email: 'john@example.com', image: null },
        };
        
        mockDb.expense.update.mockResolvedValue(mockExpense);
        
        const result = await financeService.updateExpense('expense-1', testChapterId, updateData, actor);
        
        expect(mockDb.expense.update).toHaveBeenCalledWith({
          where: {
            id: 'expense-1',
            chapterId: testChapterId,
          },
          data: updateData,
          include: {
            submittedBy: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
            budget: { select: { name: true } },
          },
        });
        
        const row = {
          amount: -150,
          description: 'Expense payment: Test Expense',
          processedAt: updateData.paidAt,
        };
        expect(mockDb.transaction.upsert).toHaveBeenCalledWith({
          where: { expenseId: 'expense-1' },
          update: row,
          create: { ...row, type: TransactionType.EXPENSE, chapterId: testChapterId, expenseId: 'expense-1' },
        });
        
        expect(result).toEqual(mockExpense);
      });

      it('should update expense without creating transaction when not paid', async () => {
        const updateData = {
          status: ExpenseStatus.APPROVED,
          approvedById: 'admin-123',
        };
        
        const mockExpense = {
          id: 'expense-1',
          title: 'Test Expense',
          description: 'Test expense description',
          amount: 150,
          status: ExpenseStatus.PENDING,
          chapterId: testChapterId,
          receiptUrl: 'https://example.com/receipt.pdf',
          submittedAt: new Date('2024-01-10'),
          approvedAt: null,
          paidAt: null,
          budgetId: null,
          submittedById: testUserId,
          approvedById: null,
          submittedBy: { id: testUserId, name: 'John Doe', email: 'john@example.com', image: null },
        };
        
        mockDb.expense.update.mockResolvedValue(mockExpense);
        
        const result = await financeService.updateExpense('expense-1', testChapterId, updateData, actor);
        
        expect(mockDb.expense.update).toHaveBeenCalledWith({
          where: {
            id: 'expense-1',
            chapterId: testChapterId,
          },
          data: updateData,
          include: {
            submittedBy: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
            budget: { select: { name: true } },
          },
        });
        
        expect(mockDb.transaction.upsert).not.toHaveBeenCalled();
        expect(mockDb.transaction.deleteMany).toHaveBeenCalledWith({ where: { expenseId: 'expense-1' } });
        expect(result).toEqual(mockExpense);
      });
    });
  });

  describe('Dues Management', () => {
    describe('getDuesPayments', () => {
      it('should fetch dues payments with user details', async () => {
        const mockDuesPayments = [
          {
            id: 'dues-1',
            amount: 100,
            status: DuesStatus.PENDING,
            createdAt: new Date('2024-01-01'),
            updatedAt: new Date('2024-01-01'),
            chapterId: testChapterId,
            userId: testUserId,
            paidAt: null,
            dueDate: new Date('2024-01-31'),
            processedAt: null,
            metadata: {},
            duesPlanId: 'plan-1',
            notes: null,
            customAmount: null,
            stripePaymentIntentId: null,
            stripeCheckoutUrl: null,
            stripeCheckoutSessionId: null,
            receiptSentAt: null,
            user: { id: testUserId, name: 'John Doe', email: 'john@example.com', image: null },
          },
        ];
        
        mockDb.duesPayment.findMany.mockResolvedValue(mockDuesPayments);
        
        const result = await financeService.getDuesPayments(testChapterId);
        
        expect(mockDb.duesPayment.findMany).toHaveBeenCalledWith({
          where: { chapterId: testChapterId },
          orderBy: { dueDate: 'desc' },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
              },
            },
            duesPlan: { select: { name: true } },
          },
        });
        expect(result).toEqual(mockDuesPayments);
      });
    });

    describe('getUserDuesPayments', () => {
      it('should fetch dues payments for a specific user with tenant isolation', async () => {
        const mockUserDuesPayments = [
          {
            id: 'dues-1',
            amount: 100,
            status: DuesStatus.PENDING,
            createdAt: new Date('2024-01-01'),
            updatedAt: new Date('2024-01-01'),
            chapterId: testChapterId,
            userId: testUserId,
            paidAt: null,
            dueDate: new Date('2024-01-31'),
            processedAt: null,
            metadata: {},
            duesPlanId: 'plan-1',
            notes: null,
            customAmount: null,
            stripePaymentIntentId: null,
            stripeCheckoutUrl: null,
            stripeCheckoutSessionId: null,
            receiptSentAt: null,
          },
        ];
        
        mockDb.duesPayment.findMany.mockResolvedValue(mockUserDuesPayments);
        
        const result = await financeService.getUserDuesPayments(testUserId, testChapterId);
        
        expect(mockDb.duesPayment.findMany).toHaveBeenCalledWith({
          where: {
            userId: testUserId,
            chapterId: testChapterId,
          },
          orderBy: { dueDate: 'desc' },
          include: { duesPlan: { select: { name: true } } },
        });
        expect(result).toEqual(mockUserDuesPayments);
      });
    });
  });

  describe('keeping the money right', () => {
    const due = {
      id: 'dues-1',
      amount: 100,
      chapterId: testChapterId,
      notes: null,
      user: { name: 'John Doe', email: 'john@example.com' },
      duesPlan: { name: 'Fall Dues' },
    };
    const setStatus = async (from: DuesStatus, to: DuesStatus) => {
      mockDb.duesPayment.findFirst.mockResolvedValue({ ...due, status: from, paidAt: null } as never);
      vi.mocked(db.duesPayment.update).mockImplementation(
        (({ data }: { data: object }) => Promise.resolve({ ...due, ...data })) as never
      );
      return financeService.setDuesStatus('dues-1', testChapterId, to, undefined, actor);
    };

    it('records who paid when dues are marked paid', async () => {
      const paid = await setStatus(DuesStatus.PENDING, DuesStatus.PAID);
      expect(paid?.paidAt).toBeInstanceOf(Date);
      expect(mockDb.transaction.upsert.mock.calls[0][0].create).toMatchObject({
        amount: 100,
        duesPaymentId: 'dues-1',
        description: 'Dues payment from John Doe',
      });
    });

    it.each([DuesStatus.WAIVED, DuesStatus.PENDING])(
      'takes the payment out again when paid dues become %s',
      async (to) => {
        const updated = await setStatus(DuesStatus.PAID, to);
        expect(updated?.paidAt).toBeNull();
        expect(mockDb.transaction.upsert).not.toHaveBeenCalled();
        expect(mockDb.transaction.deleteMany).toHaveBeenCalledWith({ where: { duesPaymentId: 'dues-1' } });
      }
    );

    it('counts only dues and tickets that were really paid', async () => {
      const empty = { _sum: { amount: 0 }, _count: 0 } as never;
      vi.mocked(db.duesPayment.aggregate).mockResolvedValue({ _sum: { amount: 300 }, _count: 3 } as never);
      vi.mocked(db.donation.aggregate).mockResolvedValue(empty);
      vi.mocked(db.eventOrder.aggregate).mockResolvedValue({ _sum: { totalCents: 4050 }, _count: 1 } as never);
      Object.assign(db.expense, { aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 50 }, _count: 1 }) });
      expect(await financeService.getIncomeAndExpenses(testChapterId)).toMatchObject({
        income: 340.5,
        expenses: 50,
        balance: 290.5,
      });
      expect(vi.mocked(db.duesPayment.aggregate).mock.calls[0][0].where).toEqual({
        chapterId: testChapterId,
        status: 'PAID',
      });
      expect(vi.mocked(db.eventOrder.aggregate).mock.calls[0][0].where).toEqual({
        chapterId: testChapterId,
        paymentStatus: 'PAID',
      });
    });

    it("doesn't bill a member twice for the same plan and day", async () => {
      mockDb.duesPayment.findMany.mockResolvedValue([{ userId: 'a' }] as never);
      vi.mocked(db.duesPayment.createManyAndReturn).mockResolvedValue([{ id: 'new', userId: 'b' }] as never);
      const result = await financeService.assignDues({
        duesPlanId: 'plan-1',
        chapterId: testChapterId,
        userIds: ['a', 'b'],
        amount: 100,
        dueDate: new Date('2027-01-15T18:30:00Z'),
      }, actor);
      expect(result.skipped).toBe(1);
      const { data } = vi.mocked(db.duesPayment.createManyAndReturn).mock.calls[0][0] as { data: { userId: string }[] };
      expect(data.map((row) => row.userId)).toEqual(['b']);
    });

    it('takes the ledger row away with deleted dues', async () => {
      vi.mocked(db.duesPayment.delete).mockResolvedValue({ ...due, status: 'PAID', dueDate: new Date() } as never);
      await financeService.deleteDuesPayment('dues-1', testChapterId, actor);
      expect(mockDb.transaction.deleteMany).toHaveBeenCalledWith({
        where: { duesPaymentId: 'dues-1', chapterId: testChapterId },
      });
      expect(db.duesPayment.delete).toHaveBeenCalled();
    });
  });

  describe('change history', () => {
    const due = {
      id: 'dues-1', amount: 285, status: DuesStatus.PENDING, paidAt: null, notes: null, chapterId: testChapterId,
      dueDate: new Date('2027-01-15T12:00:00Z'),
      user: { name: 'John Doe', email: 'john@example.com' },
      duesPlan: { name: 'Fall Dues' },
    };
    const setStatus = (status: DuesStatus, notes?: string, by: Parameters<typeof financeService.setDuesStatus>[4] = actor) => {
      mockDb.duesPayment.findFirst.mockResolvedValue(due as never);
      vi.mocked(db.duesPayment.update).mockResolvedValue({ ...due, status } as never);
      return financeService.setDuesStatus('dues-1', testChapterId, status, notes, by);
    };

    it('says who marked whose dues paid, and what they were before', async () => {
      await setStatus(DuesStatus.PAID, 'Zelle 1234');
      expect(lastEntry()).toMatchObject({
        chapterId: testChapterId,
        action: 'dues.status',
        recordId: 'dues-1',
        actorId: 'officer-1',
        actorName: 'Dana Officer',
        summary: "Marked John Doe's Fall Dues ($285.00) as paid",
        changes: [{ field: 'Status', from: 'Pending', to: 'Paid' }],
        note: 'Zelle 1234',
      });
    });

    it('names Stripe when nobody was signed in', async () => {
      await setStatus(DuesStatus.PAID, undefined, { system: 'Stripe' });
      expect(lastEntry()).toMatchObject({ actorId: null, actorName: 'Stripe' });
    });

    it('adds nothing when nothing changed', async () => {
      await setStatus(DuesStatus.PENDING);
      await financeService.updateBudget('budget-1', testChapterId, { name: 'Old Budget' }, actor);
      expect(db.changeRecord.create).not.toHaveBeenCalled();
    });

    it("doesn't save the change when the history can't be written", async () => {
      vi.mocked(db.changeRecord.create).mockRejectedValue(new Error('down'));
      // The real database undoes everything in a transaction that throws
      await expect(setStatus(DuesStatus.PAID)).rejects.toThrow('down');
    });

    it('keeps the name and status of deleted dues', async () => {
      vi.mocked(db.duesPayment.delete).mockResolvedValue({ ...due, status: DuesStatus.PAID } as never);
      await financeService.deleteDuesPayment('dues-1', testChapterId, actor);
      expect(lastEntry()).toMatchObject({
        summary: "Deleted John Doe's Fall Dues ($285.00)",
        changes: [{ field: 'Status', from: 'Paid', to: null }, { field: 'Due date', from: 'Jan 15, 2027', to: null }],
      });
    });

    it('shows an old and a new amount', async () => {
      mockDb.budget.update.mockResolvedValue({ id: 'budget-1', name: 'Old Budget', amount: 250 } as never);
      await financeService.updateBudget('budget-1', testChapterId, { amount: 250 }, actor);
      expect(lastEntry()).toMatchObject({
        summary: 'Changed budget "Old Budget"',
        changes: [{ field: 'Amount', from: '$100.00', to: '$250.00' }],
      });
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle database errors gracefully', async () => {
      const dbError = new Error('Database connection failed');
      mockDb.budget.findMany.mockRejectedValue(dbError);
      
      await expect(financeService.getBudgets(testChapterId)).rejects.toThrow('Database connection failed');
    });

    it('should handle empty results', async () => {
      mockDb.budget.findMany.mockResolvedValue([]);
      
      const result = await financeService.getBudgets(testChapterId);
      
      expect(result).toEqual([]);
    });

    it('should handle null budget result', async () => {
      mockDb.budget.findFirst.mockResolvedValue(null);
      
      const result = await financeService.getBudget('non-existent', testChapterId);
      
      expect(result).toBeNull();
    });
  });

  describe('Tenant Isolation', () => {
    it('should always include chapterId in where clauses for security', async () => {
      await financeService.getBudget('budget-1', testChapterId);
      await financeService.updateBudget('budget-1', testChapterId, { name: 'Updated' }, actor);
      await financeService.deleteBudget('budget-1', testChapterId, actor);
      
      // Verify all calls include chapterId for tenant isolation
      expect(mockDb.budget.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ chapterId: testChapterId })
        })
      );
      
      expect(mockDb.budget.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ chapterId: testChapterId })
        })
      );
      
      expect(mockDb.budget.delete).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ chapterId: testChapterId })
        })
      );
    });
  });
});

describe('a change that depends on what the dues are now', () => {
  it('decides on the locked dues, and can leave them alone', async () => {
    vi.mocked(db.$transaction).mockImplementation((async (run: (tx: typeof db) => unknown) => run(db)) as never);
    vi.mocked(db.duesPayment.findFirst).mockResolvedValue({ id: 'd', status: 'PENDING' } as never);
    vi.mocked(db.duesPayment.update).mockClear();
    vi.mocked(db.$queryRaw).mockClear();
    const decide = vi.fn(() => {
      expect(db.$queryRaw).toHaveBeenCalled();
      return null;
    });
    await financeService.changeDuesStatus('d', 'c', { system: 'Stripe' }, decide);
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({ status: 'PENDING' }));
    expect(db.duesPayment.update).not.toHaveBeenCalled();
  });
});
