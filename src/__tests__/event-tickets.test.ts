import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => {
  const db = {
    event: { findUnique: vi.fn() },
    eventTicket: { groupBy: vi.fn(), count: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
    eventOrder: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    transaction: { create: vi.fn(), deleteMany: vi.fn() },
    changeRecord: { create: vi.fn() },
    user: { findUnique: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  return { db };
});
vi.mock("@/lib/db", () => ({ prisma: db, db }));

import { seatsLeft } from "@/lib/events/ticket-rules";
import { changeOrder, placeOrder, setCheckedIn } from "@/lib/events/tickets";
import { emailTemplates } from "@/lib/mail";
import { publicOrderSchema, ticketTypeSchema } from "@/lib/validations/tickets";

const HOUR = 60 * 60 * 1000;
const soon = (hours: number) => new Date(Date.now() + hours * HOUR);
const guest = {
  id: "guest", name: "Guest", priceCents: 2000, quantity: null as number | null, maxPerPerson: 4,
  audience: "EVERYONE", isOnSale: true, salesEndAt: null as Date | null,
};
const event = {
  id: "e", title: "Spring Gala", chapterId: "c", status: "UPCOMING", capacity: null as number | null,
  startDate: soon(24), endDate: soon(27), ticketTypes: [guest],
};
const buyer = { eventId: "e", buyerName: "Jordan Lee", buyerEmail: "jordan@example.com" };
const want = (count: number, ticketTypeId = "guest") => [{ ticketTypeId, names: Array(count).fill("") }];

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
  db.event.findUnique.mockResolvedValue(event);
  db.eventTicket.groupBy.mockResolvedValue([]);
  db.eventTicket.count.mockResolvedValue(0);
  db.eventOrder.create.mockImplementation(({ data }) => ({ id: "o", ...data }));
  db.user.findUnique.mockResolvedValue({ name: "Olivia Officer" });
});

describe("getting tickets", () => {
  it("reserves a paid ticket without counting it as money", async () => {
    await placeOrder({ ...buyer, items: want(2) });
    const { data } = db.eventOrder.create.mock.calls[0][0];
    expect(data).toMatchObject({ totalCents: 4000, paymentStatus: "UNPAID", paidAt: null });
    expect(data.tickets.create.map((t: { attendeeName: string }) => t.attendeeName)).toEqual(["Jordan Lee", "Guest of Jordan Lee"]);
    expect(db.transaction.create).not.toHaveBeenCalled();
  });

  it("stops at the event's limit, across every kind of ticket", async () => {
    db.event.findUnique.mockResolvedValue({ ...event, capacity: 10, ticketTypes: [guest, { ...guest, id: "member" }] });
    db.eventTicket.groupBy.mockResolvedValue([{ ticketTypeId: "member", _count: 8 }]);
    await expect(placeOrder({ ...buyer, items: want(3) })).rejects.toThrow('Only 2 "Guest" left');
    await expect(placeOrder({ ...buyer, items: [...want(1), ...want(2, "member")] })).rejects.toThrow("left");
    await expect(placeOrder({ ...buyer, items: want(2) })).resolves.toBeTruthy();
  });

  it("stops at the ticket's own limit and the limit per person", async () => {
    db.event.findUnique.mockResolvedValue({ ...event, ticketTypes: [{ ...guest, quantity: 5 }] });
    db.eventTicket.groupBy.mockResolvedValue([{ ticketTypeId: "guest", _count: 5 }]);
    await expect(placeOrder({ ...buyer, items: want(1) })).rejects.toThrow("sold out");
    db.event.findUnique.mockResolvedValue(event);
    db.eventTicket.count.mockResolvedValue(3);
    await expect(placeOrder({ ...buyer, items: want(2) })).rejects.toThrow("The limit is 4 per person");
  });

  it("keeps member tickets for members, and nobody buys after the end", async () => {
    db.event.findUnique.mockResolvedValue({ ...event, ticketTypes: [{ ...guest, audience: "MEMBERS" }] });
    await expect(placeOrder({ ...buyer, items: want(1) })).rejects.toThrow("for members");
    await expect(placeOrder({ ...buyer, items: want(1), memberId: "u" })).resolves.toBeTruthy();
    for (const change of [{ isOnSale: false }, { salesEndAt: soon(-1) }]) {
      db.event.findUnique.mockResolvedValue({ ...event, ticketTypes: [{ ...guest, ...change }] });
      await expect(placeOrder({ ...buyer, items: want(1) })).rejects.toThrow("Guest:");
    }
    for (const change of [{ status: "CANCELED" }, { startDate: soon(-3), endDate: soon(-1) }]) {
      db.event.findUnique.mockResolvedValue({ ...event, ...change });
      await expect(placeOrder({ ...buyer, items: want(1) })).rejects.toThrow("This event");
    }
  });

  it("records money an officer takes at the door", async () => {
    await placeOrder({ ...buyer, buyerEmail: null, items: want(1), officer: { userId: "u", paidWith: "Cash", checkIn: true } });
    expect(db.eventOrder.create.mock.calls[0][0].data.tickets.create[0].checkedInAt).toBeInstanceOf(Date);
    expect(db.transaction.create.mock.calls[0][0].data).toMatchObject({ amount: 20, type: "EVENT_TICKET" });
    expect(db.changeRecord.create.mock.calls[0][0].data).toMatchObject({ action: "ticket.paid", note: "Paid with Cash" });
  });

  it("refuses links in names and too many tickets at once", () => {
    const order = { buyerName: "Jordan", buyerEmail: "J@Example.com", items: want(1) };
    expect(publicOrderSchema.parse(order).buyerEmail).toBe("j@example.com");
    expect(publicOrderSchema.safeParse({ ...order, buyerName: "Win at https://x.co" }).success).toBe(false);
    expect(publicOrderSchema.safeParse({ ...order, items: [...want(30), ...want(30, "b")] }).success).toBe(false);
    expect(publicOrderSchema.safeParse({ ...order, items: [...want(1), ...want(1)] }).success).toBe(false);
  });

  it("refuses a price below zero or part of a cent", () => {
    const type = { ...guest, description: null };
    expect(ticketTypeSchema.safeParse(type).success).toBe(true);
    for (const priceCents of [-1, 10.5, NaN]) expect(ticketTypeSchema.safeParse({ ...type, priceCents }).success).toBe(false);
  });
});

describe("changing an order", () => {
  const officer = { userId: "u" };
  const order = (fields: object) => {
    const row = { id: "o", chapterId: "c", buyerName: "Jordan Lee", totalCents: 4000, stripeCheckoutSessionId: null, paymentStatus: "UNPAID", canceledAt: null, event: { title: "Spring Gala" }, tickets: [{ checkedInAt: null }], ...fields };
    db.eventOrder.findFirst.mockResolvedValue(row);
    db.eventOrder.update.mockImplementation(({ data }) => ({ ...row, ...data }));
    db.eventTicket.updateMany.mockResolvedValue({ count: row.tickets.length });
  };
  const id = { id: "o", eventId: "e" };

  it("puts a paid order in the ledger once and takes a refund out", async () => {
    order({});
    await changeOrder(id, { action: "paid", method: "Zelle" }, officer);
    expect(db.transaction.create.mock.calls[0][0].data.amount).toBe(40);
    order({ paymentStatus: "PAID" });
    await expect(changeOrder(id, { action: "paid", method: "Zelle" }, officer)).rejects.toThrow("not waiting");
    await changeOrder(id, { action: "cancel", refunded: true }, officer);
    expect(db.transaction.deleteMany).toHaveBeenCalledWith({ where: { eventOrderId: "o" } });
    expect(db.eventOrder.update.mock.lastCall?.[0].data).toMatchObject({ paymentStatus: "REFUNDED" });
  });

  it("keeps the money in the ledger when tickets are canceled without a refund", async () => {
    order({ paymentStatus: "PAID" });
    await changeOrder(id, { action: "cancel", refunded: false }, officer);
    expect(db.transaction.deleteMany).not.toHaveBeenCalled();
    expect(db.changeRecord.create.mock.calls[0][0].data.note).toBe("The money was kept");
  });

  it("won't let a buyer cancel tickets they paid for, or anyone cancel after check-in", async () => {
    order({ paymentStatus: "PAID" });
    await expect(changeOrder(id, { action: "cancel", refunded: false }, { system: "GreekDash" })).rejects.toThrow("paid for");
    order({ tickets: [{ checkedInAt: new Date() }] });
    await expect(changeOrder(id, { action: "cancel", refunded: false }, officer)).rejects.toThrow("already checked in");
  });
});

it("lets a ticket in once", async () => {
  db.eventTicket.updateMany.mockResolvedValue({ count: 0 });
  db.eventTicket.findFirst.mockResolvedValue({ attendeeName: "Jordan Lee", checkedInAt: new Date(), canceledAt: null });
  await expect(setCheckedIn({ id: "t", eventId: "e" }, true)).rejects.toThrow("Jordan Lee is already checked in");
});

it("counts seats left", () => {
  expect(seatsLeft({ typeQuantity: null, typeSold: 9, eventCapacity: null, eventSold: 9 })).toBeNull();
  expect(seatsLeft({ typeQuantity: 5, typeSold: 1, eventCapacity: 10, eventSold: 8 })).toBe(2);
  expect(seatsLeft({ typeQuantity: 5, typeSold: 7, eventCapacity: null, eventSold: 7 })).toBe(0);
});

it("escapes what people typed in the ticket email", () => {
  const { html } = emailTemplates.eventTickets({
    name: "<b>x</b>", chapterName: "A&B", eventTitle: "<script>", eventTime: "", eventLocation: "<i>", ticketCount: "1 ticket", paymentNote: "<u>", link: "https://x",
  });
  expect(html).not.toMatch(/<script>|<b>x|<i>|<u>/);
});
