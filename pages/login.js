const form=document.querySelector('#signInForm');
const password=document.querySelector('#password');
const toggle=document.querySelector('#togglePassword');
const error=document.querySelector('#loginError');
const submit=document.querySelector('#submitLogin');

toggle.addEventListener('click',()=>{
 const showing=password.type==='password';
 password.type=showing?'text':'password';
 toggle.textContent=showing?'Hide':'Show';
 toggle.setAttribute('aria-label',showing?'Hide password':'Show password');
 toggle.setAttribute('aria-pressed',String(showing));
});

form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(submit.disabled)return;
 const fields=new FormData(form);
 error.textContent='';
 submit.disabled=true;
 submit.firstElementChild.textContent='Signing in…';
 try{
  const response=await fetch('/api/login',{
   method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({email:fields.get('email'),password:fields.get('password')})
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Unable to sign in.');
  location.replace('./pages/workspace.html');
 }catch(err){
  error.textContent=err instanceof TypeError?'Unable to connect. Check your connection and try again.':err.message;
  submit.disabled=false;
  submit.firstElementChild.textContent='Sign in';
 }
});
