/* =====================================================================
   AUTHENTICATION MODULE — behavior for login, registration and recovery.
   message(): display inline form feedback; password toggles: reveal/hide.
   Login: validate credentials, create a session and navigate to dashboard.
   Registration: validate fields, password strength and duplicate accounts.
   Recovery: verify an email locally, then update the local password.
   No email is sent: this is a local browser demonstration only.
   ===================================================================== */

const page = document.body.dataset.page;
const $ = (s,root=document)=>root.querySelector(s);
function message(text,error=false){const el=$('#formMessage');if(el){el.textContent=text;el.classList.toggle('error',error);}}
document.querySelectorAll('.toggle-password').forEach(btn=>btn.addEventListener('click',()=>{const input=btn.parentElement.querySelector('input');input.type=input.type==='password'?'text':'password';btn.textContent=input.type==='password'?'Show':'Hide';}));
if(Store.currentUser() && (page==='login'||page==='register')) location.href='dashboard.html';
if(page==='login') $('#loginForm').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),identity=f.get('identity').trim().toLowerCase(),password=f.get('password');const user=Store.users().find(u=>u.email.toLowerCase()===identity||u.username.toLowerCase()===identity);if(!user||user.password!==password)return message('Incorrect email/username or password.',true);Store.setSession(user.id,f.get('remember')==='on');location.href='dashboard.html';});
if(page==='register'){
 const pass=$('#registerForm [name=password]');pass.addEventListener('input',()=>{const v=pass.value,score=[v.length>=8,/[A-Z]/.test(v),/[a-z]/.test(v),/[0-9]/.test(v),/[^A-Za-z0-9]/.test(v)].filter(Boolean).length;$('#strengthText').textContent=['Very weak','Weak','Fair','Good','Strong'][Math.max(0,score-1)];});
 $('#registerForm').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),fullName=f.get('fullName').trim(),email=f.get('email').trim().toLowerCase(),username=f.get('username').trim(),password=f.get('password');if(password.length<8)return message('Password must be at least 8 characters.',true);if(password!==f.get('confirmPassword'))return message('Passwords do not match.',true);const users=Store.users();if(users.some(u=>u.email.toLowerCase()===email||u.username.toLowerCase()===username.toLowerCase()))return message('That email or username is already registered.',true);users.push({id:Store.uid(),fullName,email,username,password,avatar:'',createdAt:new Date().toISOString()});Store.saveUsers(users);message('Account created. Redirecting to sign in…');setTimeout(()=>location.href='index.html',900);});
}
if(page==='forgot'){
 let recoveryUser=null;$('#forgotForm').addEventListener('submit',e=>{e.preventDefault();const email=new FormData(e.currentTarget).get('email').trim().toLowerCase();recoveryUser=Store.users().find(u=>u.email.toLowerCase()===email);if(!recoveryUser)return message('No account was found with that email.',true);$('#forgotForm').hidden=true;$('#resetForm').hidden=false;message('Account verified locally. Choose a new password.');});
 $('#resetForm').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(f.get('password').length<8)return message('Use at least 8 characters.',true);if(f.get('password')!==f.get('confirmPassword'))return message('Passwords do not match.',true);const users=Store.users(),i=users.findIndex(u=>u.id===recoveryUser.id);users[i].password=f.get('password');Store.saveUsers(users);message('Password updated. You can now sign in.');$('#resetForm').hidden=true;setTimeout(()=>location.href='index.html',1200);});
}
