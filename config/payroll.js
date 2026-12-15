// Verify these illustrative rates and thresholds against current Uganda Revenue
// Authority PAYE and NSSF rules before using payroll for real compensation.
module.exports = {
  payeBands: [
    { ceiling: 235000, base: 0, rate: 0 },
    { ceiling: 335000, base: 0, rate: 0.10 },
    { ceiling: 410000, base: 10000, rate: 0.20 },
    { ceiling: Infinity, base: 25000, rate: 0.30 },
  ],
  payeSurchargeThreshold: 10000000,
  payeSurchargeRate: 0.10,
  employeeNssfRate: 0.05,
  employerNssfRate: 0.10,
  deductAbsences: false,
};
