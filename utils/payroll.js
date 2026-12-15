const policy = require('../config/payroll');

function calculatePaye(monthlyTaxableIncome) {
  const income = Math.max(0, Math.round(Number(monthlyTaxableIncome) || 0));
  let tax = 0;
  for (const band of policy.payeBands) {
    if (income <= band.ceiling) {
      const floor = band.ceiling === 235000 ? 0 : policy.payeBands[policy.payeBands.indexOf(band) - 1].ceiling;
      tax = band.base + Math.max(0, income - floor) * band.rate;
      break;
    }
  }
  if (income > policy.payeSurchargeThreshold) tax += (income - policy.payeSurchargeThreshold) * policy.payeSurchargeRate;
  return Math.round(tax);
}

function calculatePayroll({ basic, allowances = [], unpaidLeaveDays = 0, absenceDays = 0, workingDays = 22, otherDeductions = 0 }) {
  const allowanceTotal = allowances.reduce((sum, item) => sum + Math.round(Number(item.amount) || 0), 0);
  const gross = Math.max(0, Math.round(Number(basic) || 0) + allowanceTotal);
  const dayRate = workingDays > 0 ? gross / workingDays : 0;
  const unpaidLeaveDeduction = Math.round(dayRate * unpaidLeaveDays);
  const absenceDeduction = policy.deductAbsences ? Math.round(dayRate * absenceDays) : 0;
  const taxable = Math.max(0, gross - unpaidLeaveDeduction - absenceDeduction);
  const paye = calculatePaye(taxable);
  const employeeNssf = Math.round(gross * policy.employeeNssfRate);
  const employerNssf = Math.round(gross * policy.employerNssfRate);
  const net = Math.round(taxable - paye - employeeNssf - (Number(otherDeductions) || 0));
  return { basic: Math.round(Number(basic) || 0), allowances: allowanceTotal, gross, unpaidLeaveDeduction, absenceDeduction, paye, employeeNssf, employerNssf, otherDeductions: Math.round(Number(otherDeductions) || 0), net };
}

module.exports = { calculatePaye, calculatePayroll };
