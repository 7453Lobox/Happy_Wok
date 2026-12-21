import { createStart,createCsrfMiddleware,createMiddleware } from '@tanstack/react-start';
import { renderErrorPage } from './lib/error-page';
const errors=createMiddleware().server(async({next})=>{try{return await next();}catch(e){if(e && typeof e==='object' && 'statusCode' in e)throw e;console.error('Error de aplicación');return new Response(renderErrorPage(),{status:500,headers:{'Content-Type':'text/html; charset=utf-8'}});}});
export const startInstance=createStart(()=>({requestMiddleware:[errors,createCsrfMiddleware({filter:ctx=>ctx.handlerType==='serverFn'})]}));
