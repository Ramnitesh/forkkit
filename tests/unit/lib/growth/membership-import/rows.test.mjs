import assert from "node:assert/strict";
import test from "node:test";

import { dateFrom } from "../../../../../lib/growth/membership-import/columns.mjs";
import { enrollmentAmounts, groupRows, matchPlan, membershipMoney, splitList, parseAmountPaid, planSpecErrors, rowErrors, rowsFromTable } from "../../../../../lib/growth/membership-import/rows.mjs";

test("reads phone, name and amount paid by their headings", () => {
  const rows = rowsFromTable([["Mobile No", "Customer Name", "Paid"], [9876543210, "Asha", 500], ["", "", ""]]);

  assert.deepEqual([...rows], [{ plan: "", name: "Asha", phone: "9876543210", amountPaid: "500", discountPercent: "", date: "" }]);
});

test("a sheet without a phone column is refused", () => {
  assert.equal(rowsFromTable([["name", "paid"], ["Asha", 5]]), null);
});

test("blank amount means paid in full; text is refused", () => {
  assert.equal(parseAmountPaid(""), null);
  assert.equal(parseAmountPaid("₹1,200"), 1200);
  assert.ok(Number.isNaN(parseAmountPaid("abc")));
});

test("names the problems with a row", () => {
  assert.deepEqual(rowErrors({ plan: "Gold", name: "", phone: "", amountPaid: "" }), ["Phone is required"]);
  assert.deepEqual(rowErrors({ plan: "Gold", name: "", phone: "12", amountPaid: "" }), ["Phone number is not valid"]);
  assert.deepEqual(rowErrors({ plan: "Gold", name: "", phone: "9876543210", amountPaid: "x" }), ["Balance is not a number"]);
  assert.deepEqual(rowErrors({ plan: "Gold", name: "", phone: "9876543210", amountPaid: "" }), []);
});

test("a phone listed with several lines keeps each distinct one, the first selected", () => {
  const groups = groupRows([
    { plan: "Gold", name: "Asha", phone: "98765 43210", amountPaid: "500", discountPercent: "10" },
    { plan: "gold", name: "", phone: "9876543210", amountPaid: "500", discountPercent: "10" },
    { plan: "", name: "", phone: "9876543210", amountPaid: "1000", discountPercent: "15" },
    { plan: "", name: "Ravi", phone: "9123456780", amountPaid: "", discountPercent: "" },
  ]);

  assert.equal(groups.length, 2);
  assert.equal(groups[0].name, "Asha");
  assert.deepEqual(groups[0].options.map((option) => option.amountPaid), ["500", "1000"]);
  assert.equal(groups[0].selected, 0);
  assert.equal(groups[1].options.length, 1);
});

test("a line matches an existing plan by name, then by discount %, then the default", () => {
  const plans = [
    { id: "a", name: "Gold", discountPercent: 10 },
    { id: "b", name: "Silver", discountPercent: 5 },
  ];

  assert.equal(matchPlan({ plan: " silver ", discountPercent: "10" }, plans).id, "b");
  assert.equal(matchPlan({ plan: "", discountPercent: "10" }, plans).id, "a");
  assert.equal(matchPlan({ plan: "", discountPercent: "12" }, plans), null);
  assert.equal(matchPlan({ plan: "", discountPercent: "" }, plans, plans[1]).id, "b");
  assert.equal(matchPlan({ plan: "", discountPercent: "" }, plans), null);
});

test("a new plan's numbers are checked", () => {
  assert.deepEqual(planSpecErrors({ price: "999", durationDays: "365", discountPercent: "10" }), []);
  assert.equal(planSpecErrors({ price: "x", durationDays: "1.5", discountPercent: "120" }).length, 3);
});

test("a cell may list several values, but 1,200 is one amount", () => {
  assert.deepEqual(splitList("500, 1000"), ["500", "1000"]);
  assert.deepEqual(splitList("500/1000 ; 1500"), ["500", "1000", "1500"]);
  assert.deepEqual(splitList("500,1000"), ["500", "1000"]);
  assert.deepEqual(splitList("₹1,200"), ["₹1,200"]);
  assert.deepEqual(splitList("1,200, 2,500"), ["1,200", "2,500"]);
  assert.deepEqual(splitList(""), []);
});

test("several amounts in one row, and across rows, end up as options of one customer", () => {
  const groups = groupRows([
    { plan: "", name: "Asha", phone: "9876543210", amountPaid: "500, 1000", discountPercent: "10/15" },
    { plan: "", name: "", phone: "9876543210", amountPaid: "1500", discountPercent: "10" },
  ]);

  assert.equal(groups.length, 1);
  assert.deepEqual(
    groups[0].options.map((option) => [option.amountPaid, option.discountPercent]),
    [["500", "10"], ["1000", "15"], ["1500", "10"]],
  );
});

test("one % in the cell applies to every amount", () => {
  const [group] = groupRows([{ plan: "", name: "", phone: "9876543210", amountPaid: "500;1000", discountPercent: "10" }]);

  assert.deepEqual(group.options.map((option) => option.discountPercent), ["10", "10"]);
});

test("finds the discount and amount columns from loose headings", () => {
  const rows = rowsFromTable([
    ["Sr", "Mobile", "Card Type", "Offer", "Membership Fee"],
    [1, "9876543210", "Gold", "10%", 999],
    [2, "9123456780", "Silver", 0.05, "₹1,500"],
  ]);

  assert.deepEqual(rows.map((row) => [row.plan, row.discountPercent, row.amountPaid]), [
    ["Gold", "10", "999"],
    ["Silver", "5", "₹1,500"],
  ]);
  assert.deepEqual(rows.columns.map((column) => [column.field, column.heading]), [
    ["phone", "Mobile"],
    ["plan", "Card Type"],
    ["discountPercent", "Offer"],
    ["amountPaid", "Membership Fee"],
  ]);
});

test("a % written in the plan text, or in an unlabelled column, is found", () => {
  const inPlan = rowsFromTable([["Mobile", "Membership"], ["9876543210", "Gold 10% off"]]);
  assert.deepEqual([inPlan[0].plan, inPlan[0].discountPercent], ["Gold 10% off", "10"]);

  const unlabelled = rowsFromTable([["Mobile", "Amount", ""], ["9876543210", 500, "15%"], ["9123456780", 700, "20 percent"]]);
  assert.deepEqual(unlabelled.map((row) => [row.amountPaid, row.discountPercent]), [["500", "15"], ["700", "20"]]);
  assert.equal(unlabelled.columns.find((column) => column.field === "discountPercent").guessed, true);
});

test("amounts in several columns of one row are all kept", () => {
  const rows = rowsFromTable([["Mobile", "Amount 1", "Amount 2"], ["9876543210", 500, 1000]]);
  const [group] = groupRows(rows);

  assert.deepEqual(group.options.map((option) => option.amountPaid), ["500", "1000"]);
});

test("reads dates in the forms a sheet has them", () => {
  assert.equal(dateFrom("2024-03-12"), "2024-03-12");
  assert.equal(dateFrom("12/03/2024"), "2024-03-12");
  assert.equal(dateFrom("12-Mar-24"), "2024-03-12");
  assert.equal(dateFrom("5 March 2024"), "2024-03-05");
  assert.equal(dateFrom(45363), "2024-03-12");
  assert.equal(dateFrom("31/02/2024"), "");
  assert.equal(dateFrom("soon"), "");
});

test("amounts with dates are listed newest first, each keeping its own date", () => {
  const rows = rowsFromTable([
    ["Mobile", "Paid On", "Amount"],
    ["9876543210", "01/01/2024", 500],
    ["9876543210", "15/06/2024", 1000],
    ["9876543210", "", 700],
  ]);
  const [group] = groupRows(rows);

  assert.deepEqual(group.options.map((option) => [option.date, option.amountPaid]), [
    ["2024-06-15", "1000"],
    ["2024-01-01", "500"],
    ["", "700"],
  ]);
});

test("Amount 1/Date 1 columns pair by position; one date column applies to all", () => {
  const paired = groupRows(rowsFromTable([["Mobile", "Amount 1", "Date 1", "Amount 2", "Date 2"], ["9876543210", 500, "01/01/2024", 900, "01/05/2024"]]))[0];
  assert.deepEqual(paired.options.map((option) => [option.amountPaid, option.date]), [["900", "2024-05-01"], ["500", "2024-01-01"]]);
});

test("keeps the time of day when the cell has one", () => {
  assert.equal(dateFrom("12/03/2024 14:30"), "2024-03-12T14:30");
  assert.equal(dateFrom("2024-03-12T09:05:00"), "2024-03-12T09:05");
  assert.equal(dateFrom("12-Mar-2024 2:30 PM"), "2024-03-12T14:30");
  assert.equal(dateFrom("12/03/2024 12:05 am"), "2024-03-12T00:05");
  assert.equal(dateFrom(45363.5625), "2024-03-12T13:30");
  assert.equal(dateFrom("12/03/2024"), "2024-03-12");
});

test("two payments on one day are told apart and ordered by time", () => {
  const [group] = groupRows(rowsFromTable([
    ["Mobile", "Date", "Amount"],
    ["9876543210", "12/03/2024 09:00", 500],
    ["9876543210", "12/03/2024 18:15", 500],
  ]));

  assert.deepEqual(group.options.map((option) => option.date), ["2024-03-12T18:15", "2024-03-12T09:00"]);
});

test("reads dates written in many ways", () => {
  const cases = {
    "12-3-24": "2024-03-12",
    "12.03.2024": "2024-03-12",
    "2024/03/12": "2024-03-12",
    "20240312": "2024-03-12",
    "12th March 2024": "2024-03-12",
    "March 12, 2024": "2024-03-12",
    "Mar 12 2024": "2024-03-12",
    "Tuesday, 12 March 2024": "2024-03-12",
    "12 Mar'2024": "2024-03-12",
    "2024-03-12T14:30:00Z": "2024-03-12T14:30",
    "12/03/2024 02:30 PM": "2024-03-12T14:30",
    "12 March 2024 at 9:05": "2024-03-12T09:05",
    "1710253800": "2024-03-12T14:30",
    "1710253800000": "2024-03-12T14:30",
  };

  for (const [written, expected] of Object.entries(cases)) assert.equal(dateFrom(written), expected, written);
  assert.equal(dateFrom("500"), "");
  assert.equal(dateFrom("12.50"), "");
  assert.equal(dateFrom("14:30"), "");
});

test("a column is month first only when its values prove it", () => {
  assert.equal(dateFrom("03/04/2024"), "2024-04-03");
  assert.equal(dateFrom("03/04/2024", "mdy"), "2024-03-04");

  const monthFirst = rowsFromTable([["Mobile", "Date"], ["9876543210", "03/04/2024"], ["9123456780", "03/25/2024"]]);
  assert.deepEqual(monthFirst.map((row) => row.date), ["2024-03-04", "2024-03-25"]);

  const dayFirst = rowsFromTable([["Mobile", "Date"], ["9876543210", "03/04/2024"], ["9123456780", "25/03/2024"]]);
  assert.deepEqual(dayFirst.map((row) => row.date), ["2024-04-03", "2024-03-25"]);
});

test("a date column is found by its values when its heading says nothing", () => {
  const rows = rowsFromTable([["Mobile", "Amount", "Col C"], ["9876543210", 500, "12 Mar 2024"], ["9123456780", 700, "5th April 2024"]]);

  assert.deepEqual(rows.map((row) => row.date), ["2024-03-12", "2024-04-05"]);
  assert.equal(rows.columns.find((column) => column.field === "date").guessed, true);
});

test("headings like Created At or Timestamp are date columns", () => {
  const rows = rowsFromTable([["Mobile", "Created At", "Amount"], ["9876543210", "2024-03-12 10:00", 500]]);

  assert.equal(rows[0].date, "2024-03-12T10:00");
});

test("first, middle and last name columns are joined with spaces", () => {
  const rows = rowsFromTable([
    ["Surname", "Mobile", "First Name", "Middle Name", "Amount"],
    ["Verma", 9876543210, "Asha", "K.", 500],
    ["", 9123456780, "Ravi", "", 700],
  ]);

  assert.deepEqual(rows.map((row) => row.name), ["Asha K. Verma", "Ravi"]);
  assert.equal(rows.columns.filter((column) => column.field === "name").length, 3);
});

test("a single name column in any wording is used as it is", () => {
  for (const heading of ["Name", "Full Name", "Customer", "Member Name", "Guest Name"]) {
    const rows = rowsFromTable([[heading, "Mobile"], ["  Asha   Verma ", 9876543210]]);
    assert.equal(rows[0].name, "Asha Verma", heading);
  }
});

test("an unlabelled column of different names is the name, but a repeating plan column is not", () => {
  const rows = rowsFromTable([
    ["Mobile", "X", "Y"],
    ["9876543210", "Asha Verma", "Gold"],
    ["9123456780", "Ravi Shah", "Gold"],
    ["9988776655", "Meera Rao", "Gold"],
  ]);

  assert.deepEqual(rows.map((row) => row.name), ["Asha Verma", "Ravi Shah", "Meera Rao"]);
});

test("a balance may be negative, written as -120, (120) or 120-", () => {
  assert.equal(parseAmountPaid("-120"), -120);
  assert.equal(parseAmountPaid("(50)"), -50);
  assert.equal(parseAmountPaid("120-"), -120);
  assert.equal(parseAmountPaid("−₹1,200"), -1200);
  assert.deepEqual(rowErrors({ plan: "Gold", name: "", phone: "9876543210", amountPaid: "-120" }), []);
  assert.deepEqual(rowErrors({ plan: "Gold", name: "", phone: "9876543210", amountPaid: "abc" }), ["Balance is not a number"]);
});

test("a part-used balance is amber and shows what is due to reach the plan", () => {
  assert.deepEqual(membershipMoney(1000, "500"), { price: 1000, balance: 500, paid: 500, debt: 0, due: 500, creditAfterPayment: 0, level: "amber", capped: false });
  assert.deepEqual(membershipMoney(1000, ""), { price: 1000, balance: 1000, paid: 1000, debt: 0, due: 0, creditAfterPayment: 0, level: "ok", capped: false });
});

test("a negative balance is red: the plan is due in full and the overdraft comes off the first payment", () => {
  assert.deepEqual(membershipMoney(1000, "-120"), { price: 1000, balance: -120, paid: 0, debt: 120, due: 1000, creditAfterPayment: 880, level: "red", capped: false });
  assert.deepEqual(enrollmentAmounts(1000, "-120"), { amount: 1000, amountPaid: 0, openingUsed: 120 });
  assert.deepEqual(enrollmentAmounts(1000, "500"), { amount: 1000, amountPaid: 500, openingUsed: 0 });
  assert.deepEqual(enrollmentAmounts(1000, ""), { amount: null, amountPaid: null, openingUsed: 0 });
  assert.equal(membershipMoney(100, "-250").creditAfterPayment, 0);
});

test("a balance above the plan price is capped at the price", () => {
  assert.deepEqual(membershipMoney(1000, "5000"), { price: 1000, balance: 5000, paid: 1000, debt: 0, due: 0, creditAfterPayment: 0, level: "ok", capped: true });
  assert.deepEqual(enrollmentAmounts(1000, "5000"), { amount: 1000, amountPaid: 1000, openingUsed: 0 });
});

test("amount columns: wallet / new value come first so they are selected by default", () => {
  const rows = rowsFromTable([
    ["Mobile", "Old Value", "New Value", "Wallet Amount", "Scheme Name", "Transaction Amount"],
    ["9876543210", "100", "400", "450", "Gold", "300"],
  ]);
  const [group] = groupRows(rows);
  assert.deepEqual(group.options.map((option) => option.amountPaid), ["450", "400", "300", "100"]);
});
