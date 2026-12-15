// Annual leave policy defaults. Adjust these allocations to match the employer's
// approved policy; null means the leave type does not draw from a capped balance.
module.exports = {
  annualAllowances: {
    annual: 21,
    sick: 14,
    maternity: 60,
    paternity: 4,
    unpaid: null,
    compassionate: 5,
  },
  // Requests longer than this many working days require HR approval after the
  // line manager approves them.
  hrApprovalThreshold: 5,
};
