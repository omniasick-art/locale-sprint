import {handle} from './server.mjs';
export default {fetch(request,env){return handle(request,{...env,CACHE_BASE:new URL(request.url).origin})}};
