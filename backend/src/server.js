import { app } from './app.js'
import { config } from './config/env.js'
import { pool } from './database/pool.js'
import { bootstrapAdmin } from './modules/auth/router.js'

try {
  await pool.query('SELECT 1')
  await bootstrapAdmin()
} catch (error) {
  console.error(JSON.stringify({
    level: 'fatal',
    message: 'Backend startup failed before listening',
    code: error.code ?? null,
    errorName: error.name ?? 'Error',
    errorMessage: error.message ?? 'Unknown startup error',
  }))
  await pool.end().catch(() => {})
  process.exitCode = 1
  throw error
}
const server=app.listen(config.PORT,()=>console.log(JSON.stringify({level:'info',message:'Express API listening',port:config.PORT})))
let closing=false
async function shutdown(signal){if(closing)return;closing=true;console.log(JSON.stringify({level:'info',message:'Shutting down server',signal}));server.close(async()=>{await pool.end();process.exit(0)});setTimeout(()=>process.exit(1),10_000).unref()}
process.on('SIGINT',()=>shutdown('SIGINT'));process.on('SIGTERM',()=>shutdown('SIGTERM'))
process.on('uncaughtExceptionMonitor',(error,origin)=>console.error(JSON.stringify({level:'fatal',message:'Uncaught server exception',origin,code:error.code??null,errorName:error.name??'Error',errorMessage:error.message??'Unknown error'})))
process.on('unhandledRejection',(reason)=>{
 const error=reason instanceof Error?reason:new Error(String(reason))
 console.error(JSON.stringify({level:'fatal',message:'Unhandled server rejection',code:error.code??null,errorName:error.name??'Error',errorMessage:error.message??'Unknown error'}))
 process.exitCode=1
 server.close(async()=>{await pool.end()})
})
