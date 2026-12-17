import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import {createApp} from '../apps/api/src/index'
import {blank} from '@nemo/shared'
import {randomUUID} from 'node:crypto'
if(!process.env.TEST_MONGODB_URI?.startsWith('mongodb://127.0.0.1:'))throw Error('Use an isolated loopback test database.')
await mongoose.connect(process.env.TEST_MONGODB_URI)
await mongoose.model('Workspace').init()
const a=randomUUID(),b=randomUUID()
const server=createApp(undefined,async token=>token===a||token===b?token:null).listen(0,'127.0.0.1')
await new Promise<void>(resolve=>server.once('listening',resolve))
const url='http://127.0.0.1:'+(server.address() as {port:number}).port+'/api/v1/workspace'
try{
const read=async (token:string)=>(await fetch(url,{headers:{Authorization:'Bearer '+token}})).json()
const data=blank()
data.profile.name='Local test'
const put=async (rev:number)=>(await fetch(url,{method:'PUT',headers:{Authorization:'Bearer '+a,'Content-Type':'application/json'},body:JSON.stringify({rev,data})})).status
assert.equal(await put(0),200)
assert.deepEqual((await read(a)).data,data)
assert.equal((await read(b)).data,null)
assert.equal(await put(0),409)
assert.deepEqual((await Promise.all([put(1),put(1)])).sort(),[200,409])
assert.equal((await read(a)).rev,2)
console.log('PASS MongoDB create, read, user isolation, stale write and concurrent edit')
}finally{
server.close()
await mongoose.model('Workspace').deleteOne({owner:a})
await mongoose.disconnect()
}
