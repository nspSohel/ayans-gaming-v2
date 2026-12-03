function json(data,status=200){return Response.json(data,{status,headers:{"Cache-Control":"no-store"}})}
export async function onRequestPut({request,env,params}){
  let b;try{b=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const name=String(b.name||"").trim();if(!name)return json({error:"Product name is required"},400);
  await env.DB.prepare("UPDATE products SET name=?,category=?,description=?,price=?,image_url=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
    .bind(name,String(b.category||"Gaming Account"),String(b.description||""),String(b.price||""),String(b.image_url||""),["available","sold","hidden"].includes(b.status)?b.status:"available",params.id).run();
  return json({ok:true});
}
export async function onRequestDelete({env,params}){
  await env.DB.prepare("DELETE FROM products WHERE id=?").bind(params.id).run();
  return new Response(null,{status:204});
}
