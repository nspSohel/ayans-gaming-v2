function json(data, status=200){return Response.json(data,{status,headers:{"Cache-Control":"no-store"}})}
export async function onRequestPost({request,env}){
  let b;try{b=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const name=String(b.name||"").trim();if(!name)return json({error:"Product name is required"},400);
  const id=crypto.randomUUID();
  await env.DB.prepare("INSERT INTO products (id,name,category,description,price,image_url,status) VALUES (?,?,?,?,?,?,?)")
    .bind(id,name,String(b.category||"Gaming Account"),String(b.description||""),String(b.price||""),String(b.image_url||""),["available","sold","hidden"].includes(b.status)?b.status:"available").run();
  return json({id,ok:true},201);
}
