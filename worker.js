export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const json = (data, status = 200) =>
      Response.json(data, {
        status,
        headers: { "Cache-Control": "no-store" }
      });

    try {
      // GET PRODUCTS
      if (path === "/api/products" && request.method === "GET") {
        const { results = [] } = await env.DB.prepare(
          `SELECT id, name, category, description, price,
          image_url, status FROM products ORDER BY created_at DESC`
        ).all();

        return json(results);
      }

      // ADD PRODUCT
      if (path === "/api/admin/products" && request.method === "POST") {
        let b;
        try { b = await request.json(); }
        catch { return json({ error: "Invalid JSON" }, 400); }

        const name = String(b.name || "").trim();
        if (!name) return json({ error: "Product name is required" }, 400);

        const id = crypto.randomUUID();

        await env.DB.prepare(
          `INSERT INTO products
          (id,name,category,description,price,image_url,status)
          VALUES (?,?,?,?,?,?,?)`
        ).bind(
          id,
          name,
          String(b.category || "Gaming Account"),
          String(b.description || ""),
          String(b.price || ""),
          String(b.image_url || ""),
          ["available","sold","hidden"].includes(b.status)
            ? b.status : "available"
        ).run();

        return json({ id, ok: true }, 201);
      }

      // EDIT OR DELETE PRODUCT
      const match = path.match(/^\/api\/admin\/products\/([^/]+)$/);

      if (match) {
        const id = decodeURIComponent(match[1]);

        if (request.method === "PUT") {
          let b;
          try { b = await request.json(); }
          catch { return json({ error: "Invalid JSON" }, 400); }

          const name = String(b.name || "").trim();
          if (!name) return json({ error: "Product name is required" }, 400);

          const result = await env.DB.prepare(
            `UPDATE products SET name=?, category=?, description=?,
            price=?, image_url=?, status=?,
            updated_at=CURRENT_TIMESTAMP WHERE id=?`
          ).bind(
            name,
            String(b.category || "Gaming Account"),
            String(b.description || ""),
            String(b.price || ""),
            String(b.image_url || ""),
            ["available","sold","hidden"].includes(b.status)
              ? b.status : "available",
            id
          ).run();

          return json({ ok: true, changes: result.meta.changes });
        }

        if (request.method === "DELETE") {
          await env.DB.prepare(
            "DELETE FROM products WHERE id=?"
          ).bind(id).run();

          return new Response(null, { status: 204 });
        }
      }

      // OTHER API REQUESTS
      if (path.startsWith("/api/")) {
        return json({ error: "API route not found" }, 404);
      }

      // WEBSITE AND ADMIN HTML FILES
      return env.ASSETS.fetch(request);

    } catch (error) {
      return json({ error: "Server error" }, 500);
    }
  }
};
