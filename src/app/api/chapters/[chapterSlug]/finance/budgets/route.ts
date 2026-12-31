import { NextResponse } from "next/server";
import { z } from "zod";

import { financeService } from "@/lib/services/finance-service";
import { requireFinanceAccess, FinanceAccessError, FinanceAccessRole } from "@/lib/finance/auth-check";
import { BudgetStatus } from "@/generated/prisma";
import { budgetInputSchema } from "@/lib/validations/finance";

// GET /api/chapters/[chapterSlug]/finance/budgets - Get all budgets for a chapter
export async function GET(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    // Get chapter slug from params
    const { chapterSlug } = await params;
    
    // Use our finance access check utility to verify tenant access and feature availability
    // The chapter's money is for admins and owners only
    const { chapter } = await requireFinanceAccess(chapterSlug, FinanceAccessRole.ADMIN);

    // Get budgets
    const status = z.nativeEnum(BudgetStatus).safeParse(new URL(request.url).searchParams.get("status"));
    const budgets = await financeService.getBudgets(chapter.id, status.data);

    return NextResponse.json(budgets);
  } catch (error) {
    if (error instanceof FinanceAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching budgets:", error);
    return NextResponse.json(
      { error: "Failed to fetch budgets" },
      { status: 500 }
    );
  }
}

// POST /api/chapters/[chapterSlug]/finance/budgets - Create a new budget
export async function POST(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    // Get chapter slug from params
    const { chapterSlug } = await params;
    
    // Use our finance access check utility to verify tenant access and feature availability
    // For creating budgets, we require ADMIN access to ensure proper financial controls
    const { chapter, membership } = await requireFinanceAccess(chapterSlug, FinanceAccessRole.ADMIN);

    // Parse and validate request body
    const body = await request.json();
    
    const budgetData = { ...budgetInputSchema.parse(body), chapterId: chapter.id };
    
    // Create budget
    const budget = await financeService.createBudget(budgetData, { userId: membership.userId });

    return NextResponse.json(budget, { status: 201 });
  } catch (error) {
    if (error instanceof FinanceAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creating budget:", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request data", issues: error.issues },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to create budget" },
      { status: 500 }
    );
  }
}
