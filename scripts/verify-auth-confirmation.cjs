const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
let signupOptions,resendOptions;
const api={auth:{signUp:async o=>{signupOptions=o;return {data:{user:{id:'test',identities:[]}},error:null}},resend:async o=>{resendOptions=o;return {error:null}}}};
const exportsObject={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/auth-service.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:exportsObject,console,window:{location:{origin:'https://example.test'}},require:n=>n==='@/lib/supabase'?{supabase:api}:n==='./config'?{USE_MOCK_DATA:false}:n==='./post-login-routing'?{}:(()=>{throw Error(n)})()});
(async()=>{
 await assert.rejects(exportsObject.signUpWithEmail('test@example.test','not-used','Teste','owner'),e=>e.message.includes('Google ou senha'));
 assert.equal(signupOptions.options.emailRedirectTo,'https://example.test/auth/callback');
 await exportsObject.resendConfirmation(' test@example.test ');
 assert.equal(resendOptions.email,'test@example.test');
 assert.equal(resendOptions.options.emailRedirectTo,'https://example.test/auth/callback');
 api.auth.resend=async()=>({error:{message:'email rate limit exceeded',code:'over_email_send_rate_limit'}});
 await assert.rejects(exportsObject.resendConfirmation('test@example.test'),e=>e.message.includes('Limite'));
 console.log('PASS: duplicate signup, PKCE confirmation callback, resend and delivery rate-limit handling');
})().catch(e=>{console.error(e);process.exitCode=1});
