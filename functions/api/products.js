export async function onRequestGet({ env }) {
  const { results = [] } = await env.DB.prepare(
    "SELECT id, name, category, description, price, image_url, status FROM products ORDER BY created_at DESC"
  ).all();
  return Response.json(results);
}
