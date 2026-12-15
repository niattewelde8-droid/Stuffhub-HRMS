const express = require('express');
const { body, validationResult } = require('express-validator');
const Employee = require('../../models/Employee');
const Salary = require('../../models/Salary');
const { loadPageUser, pageLoginRequired, pageRole } = require('../../middleware/pageAuth');
const { csrfToken, checkCsrf, flash, setFlash } = require('../../utils/pages');
const router = express.Router();
router.use(loadPageUser, csrfToken, flash);
router.use((req, res, next) => { res.locals.currentPath = req.path; next(); });

router.get('/employees', pageLoginRequired, pageRole('admin','hr_manager','payroll_officer','line_manager'), async (req, res) => {
  let filter = {};
  if (req.user.role === 'line_manager') { const me = await Employee.findOne({ user: req.user._id }); filter = me ? { manager: me._id } : { _id: null }; }
  if (req.query.status === 'exited' && req.user.role !== 'line_manager') filter.status = 'exited';
  else filter.status = { $ne: 'exited' };
  const employees = await Employee.find(filter).sort('employeeNo').populate('manager', 'employeeNo firstName lastName');
  res.render('employees/index', { title: 'Employees', user: req.user, employees });
});
router.get('/employees/new', pageLoginRequired, pageRole('admin','hr_manager'), async (req, res) => res.render('employees/form', { title: 'Add employee', user: req.user, employee: {}, formErrors: {}, managers: await Employee.find({ status: { $ne:'exited' } }).sort('employeeNo') }));
const employeeChecks = [body('firstName').trim().isLength({ min:1,max:80 }), body('lastName').trim().isLength({ min:1,max:80 }), body('phone').optional({values:'falsy'}).trim().isLength({max:30}), body('department').optional({values:'falsy'}).trim().isLength({max:100}), body('jobTitle').optional({values:'falsy'}).trim().isLength({max:100}), body('manager').optional({values:'falsy'}).isMongoId(), body('startDate').optional({values:'falsy'}).isISO8601(), body('status').optional({values:'falsy'}).isIn(['onboarding','active','offboarding','exited'])];
router.post('/employees', pageLoginRequired, pageRole('admin','hr_manager'), checkCsrf, ...employeeChecks, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).render('employees/form', { title: 'Add employee', user: req.user, employee: req.body, formErrors: errors.mapped(), managers: await Employee.find({ status: { $ne:'exited' } }).sort('employeeNo') });
  try {
    const employee = await Employee.create({ firstName:req.body.firstName,lastName:req.body.lastName,phone:req.body.phone,department:req.body.department,jobTitle:req.body.jobTitle,startDate:req.body.startDate||undefined,status:req.body.status||'onboarding',manager:req.body.manager||undefined,employeeNo:'EMP'+String((await Employee.countDocuments())+1).padStart(4,'0') });
    setFlash(res,'Employee record created.'); res.redirect('/employees/'+employee._id);
  } catch { setFlash(res,'Could not create employee record.'); res.redirect('/employees/new'); }
});
router.get('/employees/:id/edit', pageLoginRequired, pageRole('admin','hr_manager'), async (req,res) => {
  const employee=await Employee.findById(req.params.id);
  if(!employee)return res.status(404).render('error',{title:'Not found',message:'Employee record not found.',user:req.user});
  res.render('employees/form',{title:'Edit employee',user:req.user,employee,formErrors:{},managers:await Employee.find({_id:{$ne:employee._id},status:{$ne:'exited'}}).sort('employeeNo')});
});
router.post('/employees/:id', pageLoginRequired, pageRole('admin','hr_manager'), checkCsrf, ...employeeChecks, async (req,res) => {
  const errors=validationResult(req);
  if(!errors.isEmpty()){
    const current=await Employee.findById(req.params.id);
    if(!current)return res.status(404).render('error',{title:'Not found',message:'Employee record not found.',user:req.user});
    const managers=await Employee.find({_id:{$ne:current._id},status:{$ne:'exited'}}).sort('employeeNo');
    return res.status(400).render('employees/form',{title:'Edit employee',user:req.user,employee:{...req.body,_id:current._id},formErrors:errors.mapped(),managers});
  }
  try {
    await Employee.findByIdAndUpdate(req.params.id,{firstName:req.body.firstName,lastName:req.body.lastName,phone:req.body.phone,department:req.body.department,jobTitle:req.body.jobTitle,startDate:req.body.startDate||null,status:req.body.status,manager:req.body.manager||null},{returnDocument:'after',runValidators:true});
    setFlash(res,'Employee record updated.');res.redirect('/employees/'+req.params.id);
  } catch { setFlash(res,'Could not update this employee record.');res.redirect('/employees/'+req.params.id+'/edit'); }
});
router.get('/employees/:id', pageLoginRequired, async (req,res) => {
  const employee=await Employee.findById(req.params.id).populate('manager','employeeNo firstName lastName');
  if(!employee)return res.status(404).render('error',{title:'Not found',message:'Employee record not found.',user:req.user});
  const own=Boolean(await Employee.exists({_id:employee._id,user:req.user._id}));
  const me=req.user.role==='line_manager'?await Employee.findOne({user:req.user._id}):null;
  const managed=Boolean(me&&String(employee.manager&&employee.manager._id||employee.manager)===String(me._id));
  if(!own&&!managed&&!['admin','hr_manager','payroll_officer'].includes(req.user.role))return res.status(403).render('error',{title:'Access denied',message:'You do not have permission to view this employee record.',user:req.user});
  const salaryAllowed=(own&&req.user.role==='employee')||['hr_manager','payroll_officer'].includes(req.user.role);
  const salary=salaryAllowed?await Salary.findOne({employee:employee._id}):null;
  res.render('employees/show',{title:employee.firstName+' '+employee.lastName,user:req.user,employee,salary,salaryAllowed});
});
router.post('/employees/:id/salary',pageLoginRequired,pageRole('hr_manager','payroll_officer'),checkCsrf,body('baseSalaryUGX').isInt({min:0}),body('bankName').optional({values:'falsy'}).trim().isLength({max:100}),body('bankAccount').optional({values:'falsy'}).trim().isLength({max:40}),body('nssfNo').optional({values:'falsy'}).trim().isLength({max:40}),async(req,res)=>{
  if(!validationResult(req).isEmpty()){setFlash(res,'Enter a valid whole-number salary.');return res.redirect('/employees/'+req.params.id);}
  await Salary.findOneAndUpdate({employee:req.params.id},{employee:req.params.id,baseSalaryUGX:Number(req.body.baseSalaryUGX),bankName:req.body.bankName,bankAccount:req.body.bankAccount,nssfNo:req.body.nssfNo},{upsert:true,returnDocument:'after',runValidators:true});
  setFlash(res,'Salary details saved.');res.redirect('/employees/'+req.params.id);
});
router.use((req,res)=>res.status(404).render('error',{title:'Page not found',message:'We could not find that page.',user:req.user}));
router.use((err,req,res,next)=>{console.error(err);res.status(500).render('error',{title:'Something went wrong',message:'Please try again later.',user:req.user});});
module.exports=router;
