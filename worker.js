const LOGIN_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#080b16">
<title>AYANS GAMING Admin Login</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080b16;color:white;font-family:Arial;padding:20px}
main{width:100%;max-width:380px;background:#121a2b;padding:28px;border:1px solid #26334c;border-radius:16px}
h2{text-align:center}
p{text-align:center;color:#aab4c8}
input,button{width:100%;padding:14px;border-radius:9px;margin-top:14px;font-size:16px}
input{background:#080b16;border:1px solid #34425d;color:white}
button{background:#16c784;border:0;font-weight:bold;cursor:pointer}
#error{color:#ff7373;min-height:20px}
</style>
</head>
<body>
<main>
<h2>AYANS GAMING</h2>
<p>Admin Panel Login</p>
<form id="login">
<input id="password" type="password" placeholder="Admin Password" required autocomplete="current-password">
<button type="submit">LOGIN</button>
</form>
<p id="error"></p>
</main>
<script>
document.getElementById("login").addEventListener("submit",async e=>{
 e.preventDefault();
 const error=document.getElementById("error");
 error.textContent="Checking...";
 try{
  const r=await fetch("/api/admin/login",{
   method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({password:document.getElementById("password").value})
  });
  if(r.ok) location.replace("/admin/");
  else error.textContent="Incorrect password. Try again.";
 }catch(e){error.textContent="Connection error. Try again.";}
});
</script>
</body>
</html>`;

export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+/g, "/");
  const encoder = new TextEncoder();
  const cookieName = "AYANS_ADMIN_SESSION";
  const duration = 8 * 60 * 60;

  const json = (data, status = 200, headers = {}) =>
   Response.json(data, {
    status,
    headers: {"Cache-Control":"no-store", ...headers}
   });

  function redirect(location) {
   return new Response(null, {
    status:302,
    headers:{"Location":location,"Cache-Control":"no-store"}
   });
  }

  function base64url(bytes) {
   let binary="";
   for(const b of bytes) binary+=String.fromCharCode(b);
   return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }

  function decodeBase64url(value) {
   let s=value.replace(/-/g,"+").replace(/_/g,"/");
   s+="=".repeat((4-s.length%4)%4);
   const binary=atob(s);
   return Uint8Array.from(binary,c=>c.charCodeAt(0));
  }

  async function getKey() {
   return crypto.subtle.importKey(
    "raw",encoder.encode(env.SESSION_SECRET),
    {name:"HMAC",hash:"SHA-256"},false,["sign","verify"]
   );
  }

  async function createSession() {
   const expires=Math.floor(Date.now()/1000)+duration;
   const payload=expires+"."+crypto.randomUUID();
   const signature=await crypto.subtle.sign(
    "HMAC",await getKey(),encoder.encode(payload)
   );
   return payload+"."+base64url(new Uint8Array(signature));
  }

  async function isLoggedIn() {
   try {
    const cookies=request.headers.get("Cookie")||"";
    const item=cookies.split(";").map(x=>x.trim())
     .find(x=>x.startsWith(cookieName+"="));
    if(!item)return false;

    const parts=item.slice(cookieName.length+1).split(".");
    if(parts.length!==3)return false;

    const expires=Number(parts[0]);
    if(!Number.isSafeInteger(expires)||expires<=Math.floor(Date.now()/1000))return false;

    return await crypto.subtle.verify(
     "HMAC",await getKey(),decodeBase64url(parts[2]),
     encoder.encode(parts[0]+"."+parts[1])
    );
   }catch{return false;}
  }

  function validOrigin() {
   return request.headers.get("Origin")===url.origin;
  }

  try {
   if(!env.ADMIN_PASSWORD||!env.SESSION_SECRET){
    return json({error:"Admin security is not configured"},503);
   }

   // LOGIN PAGE
   if(path==="/admin/login")return redirect(url.origin+"/admin/login/");

   if(path==="/admin/login/"){
    return new Response(LOGIN_PAGE,{
     headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}
    });
   }

   // LOGIN API
   if(path==="/api/admin/login"){
    if(request.method!=="POST")return json({error:"Method not allowed"},405);
    if(!validOrigin())return json({error:"Forbidden"},403);

    let body;
    try{body=await request.json();}
    catch{return json({error:"Invalid JSON"},400);}

    if(typeof body.password!=="string"||body.password!==env.ADMIN_PASSWORD){
     return json({error:"Incorrect password"},401);
    }

    const token=await createSession();
    return json({ok:true},200,{
     "Set-Cookie":cookieName+"="+token+
      "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age="+duration
    });
   }

   // LOGOUT API
   if(path==="/api/admin/logout"){
    if(request.method!=="POST")return json({error:"Method not allowed"},405);
    if(!validOrigin())return json({error:"Forbidden"},403);
    return new Response(null,{
     status:204,
     headers:{
      "Set-Cookie":cookieName+"=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0",
      "Cache-Control":"no-store"
     }
    });
   }

   // PROTECT ADMIN PAGES
   if(path==="/admin"||path.startsWith("/admin/")){
    if(!(await isLoggedIn()))return redirect(url.origin+"/admin/login/");
   }

   // PROTECT ADMIN APIs
   if(path==="/api/admin"||path.startsWith("/api/admin/")){
    if(!(await isLoggedIn()))return json({error:"Unauthorized"},401);
    if(["POST","PUT","DELETE"].includes(request.method)&&!validOrigin()){
     return json({error:"Forbidden"},403);
    }
   }

   // UPLOAD PRODUCT IMAGE TO R2
   if(path==="/api/admin/upload"&&request.method==="POST"){
    if(!env.IMAGES)return json({error:"R2 binding IMAGES is missing"},503);

    let form;
    try{form=await request.formData();}
    catch{return json({error:"Invalid upload form"},400);}

    const file=form.get("image");
    if(!file||typeof file==="string"||typeof file.arrayBuffer!=="function"){
     return json({error:"Please choose an image"},400);
    }

    const allowed={
     "image/jpeg":"jpg",
     "image/png":"png",
     "image/webp":"webp",
     "image/gif":"gif"
    };

    const extension=allowed[file.type];
    if(!extension)return json({error:"Only JPG, PNG, WEBP and GIF images are allowed"},400);
    if(file.size>5*1024*1024)return json({error:"Image must be 5 MB or smaller"},400);
    if(file.size===0)return json({error:"The selected image is empty"},400);

    const key="products/"+crypto.randomUUID()+"."+extension;

    await env.IMAGES.put(key,file.stream(),{
     httpMetadata:{
      contentType:file.type,
      cacheControl:"public, max-age=31536000"
     }
    });

    return json({
     ok:true,
     key,
     image_url:"/images/"+key
    },201);
   }

   // SERVE R2 IMAGES
   if(path.startsWith("/images/")&&request.method==="GET"){
    if(!env.IMAGES)return new Response("Image storage unavailable",{status:503});

    const key=path.slice("/images/".length);
    if(!key||key.includes(".."))return new Response("Not found",{status:404});

    const object=await env.IMAGES.get(key);
    if(!object)return new Response("Image not found",{status:404});

    const headers=new Headers();
    object.writeHttpMetadata(headers);
    headers.set("ETag",object.httpEtag);
    headers.set("Cache-Control","public, max-age=31536000");
    headers.set("X-Content-Type-Options","nosniff");

    return new Response(object.body,{headers});
   }

   // PUBLIC PRODUCT LIST
   if(path==="/api/products"&&request.method==="GET"){
    const {results=[]}=await env.DB.prepare(
     `SELECT id,name,category,description,price,image_url,status
      FROM products ORDER BY created_at DESC`
    ).all();
    return json(results);
   }

   // ADD PRODUCT
   if(path==="/api/admin/products"&&request.method==="POST"){
    let b;
    try{b=await request.json();}
    catch{return json({error:"Invalid JSON"},400);}

    const name=String(b.name||"").trim();
    if(!name)return json({error:"Product name is required"},400);

    const id=crypto.randomUUID();
    await env.DB.prepare(
     `INSERT INTO products
      (id,name,category,description,price,image_url,status)
      VALUES (?,?,?,?,?,?,?)`
    ).bind(
     id,name,String(b.category||"Gaming Account"),
     String(b.description||""),String(b.price||""),
     String(b.image_url||""),
     ["available","sold","hidden"].includes(b.status)?b.status:"available"
    ).run();

    return json({id,ok:true},201);
   }

   // EDIT OR DELETE PRODUCT
   const match=path.match(/^\/api\/admin\/products\/([^/]+)$/);

   if(match){
    const id=decodeURIComponent(match[1]);

    if(request.method==="PUT"){
     let b;
     try{b=await request.json();}
     catch{return json({error:"Invalid JSON"},400);}

     const name=String(b.name||"").trim();
     if(!name)return json({error:"Product name is required"},400);

     const result=await env.DB.prepare(
      `UPDATE products SET name=?,category=?,description=?,
       price=?,image_url=?,status=?,updated_at=CURRENT_TIMESTAMP
       WHERE id=?`
     ).bind(
      name,String(b.category||"Gaming Account"),
      String(b.description||""),String(b.price||""),
      String(b.image_url||""),
      ["available","sold","hidden"].includes(b.status)?b.status:"available",
      id
     ).run();

     return json({ok:true,changes:result.meta.changes});
    }

    if(request.method==="DELETE"){
     await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
     return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
    }
   }

   // UNKNOWN API
   if(path.startsWith("/api/"))return json({error:"API route not found"},404);

   // STATIC ASSETS
   return env.ASSETS.fetch(request);

  }catch(error){
   return json({error:"Server error"},500);
  }
 }
};
