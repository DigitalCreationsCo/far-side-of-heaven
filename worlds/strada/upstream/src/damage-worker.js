import {connectDamageWorker} from './damage-channel.js'

if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope)connectDamageWorker(globalThis)
