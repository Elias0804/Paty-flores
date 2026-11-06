import json
import os
import sqlite3
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse


HOST = "127.0.0.1"
PORT = int(os.environ.get("PORT", "8000"))
DATA_DIR = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "PatyFlores"
DATABASE = DATA_DIR / "store.sqlite3"
INITIAL_PRODUCTS = [
    {
        "id": "buque-rosas",
        "name": "Buque de rosas",
        "description": "Rosas selecionadas para celebrar os momentos que merecem ficar na memoria.",
        "price": 89.9,
        "category": "Buques",
        "stock": 12,
        "color": "rose",
        "symbol": "✿",
    },
    {
        "id": "jardim-mesa",
        "name": "Jardim de mesa",
        "description": "Uma composicao verde, pronta para trazer mais vida para dentro de casa.",
        "price": 129.9,
        "category": "Plantas",
        "stock": 8,
        "color": "leaf",
        "symbol": "❋",
    },
    {
        "id": "vaso-ceramico",
        "name": "Vaso ceramico",
        "description": "Uma peca artesanal para acompanhar suas flores e plantas favoritas.",
        "price": 74.5,
        "category": "Vasos",
        "stock": 10,
        "color": "clay",
        "symbol": "◒",
    },
    {
        "id": "kit-presente",
        "name": "Kit presente",
        "description": "Uma combinacao especial, embalada com cuidado para surpreender.",
        "price": 159.9,
        "category": "Presentes",
        "stock": 5,
        "color": "sun",
        "symbol": "✳",
    },
]

PAGE = r"""<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f8f6ef">
  <title>Paty Flores | Flores para estar perto</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700&display=swap');
    :root{font-family:'DM Sans',sans-serif;color:#25352d;background:#f8f6ef;font-synthesis:none;text-rendering:optimizeLegibility;--ink:#25352d;--green:#355c48;--pink:#e8b8aa;--line:#dedfd3;--paper:#fffefa}
    *{box-sizing:border-box}body{margin:0}button,input,select{font:inherit}button{cursor:pointer}.topline{padding:10px 18px;text-align:center;background:#355c48;color:white;font-size:12px;letter-spacing:.06em}.nav{height:76px;display:flex;align-items:center;justify-content:space-between;max-width:1180px;padding:0 28px;margin:auto}.brand{font-family:'Playfair Display',serif;font-size:24px;color:var(--ink);text-decoration:none}.brand span{color:#a85849}.cart-button{border:1px solid var(--line);background:transparent;color:var(--ink);padding:10px 15px;border-radius:3px}.cart-count{display:inline-grid;place-items:center;min-width:21px;height:21px;border-radius:50%;background:#e9c5b7;margin-left:5px;font-size:12px}.hero{max-width:1180px;margin:0 auto;padding:48px 28px 52px;display:grid;grid-template-columns:1.05fr .95fr;gap:50px;align-items:center}.eyebrow{text-transform:uppercase;letter-spacing:.18em;font-size:11px;font-weight:700;color:#a85849}.hero h1{font:600 clamp(42px,5vw,68px)/1.04 'Playfair Display',serif;letter-spacing:0;margin:15px 0}.hero p{line-height:1.8;color:#667168;max-width:440px}.hero-art{height:340px;position:relative;overflow:hidden;background:#ecd8c7;display:grid;place-items:center}.hero-art:before,.hero-art:after{content:'';position:absolute;border-radius:50%;border:1px solid rgba(255,255,255,.65)}.hero-art:before{width:280px;height:280px}.hero-art:after{width:220px;height:220px}.hero-flower{font-size:150px;color:#a85849;filter:drop-shadow(0 12px 10px #7d493544);z-index:1}.hero-caption{position:absolute;right:18px;bottom:16px;font:italic 14px 'Playfair Display',serif;color:#59453c}.shop{max-width:1180px;margin:auto;padding:36px 28px 80px;border-top:1px solid var(--line)}.shop-heading{display:flex;justify-content:space-between;align-items:end;gap:20px;margin-bottom:23px}.shop h2{font:600 33px 'Playfair Display',serif;margin:0}.shop-heading p{font-size:13px;color:#748078;margin:8px 0 0}.filters{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:24px}.search{flex:1 1 230px;max-width:340px;padding:11px 13px;border:1px solid var(--line);background:var(--paper);border-radius:3px}.filter{padding:9px 13px;border:1px solid var(--line);background:transparent;color:#506056;border-radius:3px}.filter.active{background:var(--green);border-color:var(--green);color:white}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}.product{background:var(--paper);border:1px solid #e5e3d9}.product-art{height:185px;display:grid;place-items:center;position:relative;overflow:hidden}.product-art:after{content:'';position:absolute;width:125px;height:125px;border:1px solid #ffffff9c;border-radius:50%}.product-art.rose{background:#f0d4cc;color:#a85849}.product-art.leaf{background:#d8e3d2;color:#527251}.product-art.clay{background:#ebd9c6;color:#ad684a}.product-art.sun{background:#eee3bb;color:#ad8b39}.product-art span{z-index:1;font-size:81px}.product-info{padding:15px}.category{font-size:10px;text-transform:uppercase;letter-spacing:.15em;color:#a85849;font-weight:700}.product h3{font:600 20px 'Playfair Display',serif;margin:7px 0}.description{font-size:12px;line-height:1.7;color:#758078;min-height:42px}.product-bottom{display:flex;justify-content:space-between;align-items:center;margin-top:15px}.price{font-size:15px;font-weight:700}.add{border:0;background:var(--green);color:white;padding:9px 12px;border-radius:2px;font-size:12px}.add:disabled{opacity:.45;cursor:not-allowed}.stock{font-size:11px;color:#768179;margin-top:10px}.empty{padding:40px 0;color:#69766d}.footer{border-top:1px solid var(--line);padding:22px;text-align:center;font-size:12px;color:#69766d}.notice{position:fixed;bottom:20px;left:50%;transform:translate(-50%,20px);background:var(--ink);color:white;padding:12px 18px;opacity:0;transition:.2s;pointer-events:none;z-index:2}.notice.show{opacity:1;transform:translate(-50%,0)}.overlay{position:fixed;inset:0;background:#14221bb3;display:none;justify-content:flex-end;z-index:3}.overlay.open{display:flex}.drawer{width:min(430px,100%);height:100%;background:var(--paper);padding:24px;overflow:auto}.drawer-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:14px}.drawer h2{font:600 27px 'Playfair Display',serif;margin:0}.close{border:0;background:none;font-size:25px;color:var(--ink)}.cart-line{padding:16px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;gap:10px}.cart-line small{display:block;color:#778078;margin-top:5px}.quantity{display:flex;align-items:center;gap:8px}.quantity button{width:27px;height:27px;border:1px solid var(--line);background:white}.total{display:flex;justify-content:space-between;margin:20px 0;font-weight:700}.checkout-form{display:grid;gap:10px}.checkout-form input{width:100%;padding:11px;border:1px solid var(--line);background:white}.checkout-form button{background:var(--green);color:white;border:0;padding:13px}.checkout-form button:disabled{opacity:.5}.cart-empty{color:#778078;padding:24px 0}
    @media(max-width:850px){.hero{gap:25px}.hero-art{height:290px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:560px){.nav{height:65px;padding:0 18px}.hero{grid-template-columns:1fr;padding:32px 18px 40px;gap:24px}.hero h1{font-size:48px}.hero-art{height:220px}.hero-flower{font-size:115px}.shop{padding:30px 18px 55px}.shop-heading{align-items:start;flex-direction:column}.shop h2{font-size:29px}.grid{gap:11px}.product-art{height:135px}.product-art span{font-size:64px}.product-info{padding:11px}.product h3{font-size:17px}.description{font-size:11px}.product-bottom{align-items:start;flex-direction:column;gap:10px}.add{width:100%}.filters{gap:6px}.filter{padding:8px 10px;font-size:12px}}
  </style>
</head>
<body>
  <div class="topline">FLORES E AFETO, PREPARADOS COM CUIDADO</div>
  <header class="nav"><a class="brand" href="#inicio">paty <span>flores</span></a><button class="cart-button" id="open-cart" aria-label="Abrir carrinho">Sacola <span class="cart-count" id="cart-count">0</span></button></header>
  <main>
    <section class="hero" id="inicio"><div><span class="eyebrow">Um gesto que floresce</span><h1>Flores para<br>estar perto.</h1><p>Buques, plantas e presentes escolhidos para transformar dias comuns em lembrancas queridas.</p><a class="filter active" href="#produtos" style="display:inline-block;text-decoration:none;margin-top:10px">Conhecer a loja</a></div><div class="hero-art" aria-label="Ilustracao de flor"><span class="hero-flower">✿</span><span class="hero-caption">Um carinho em forma de flor</span></div></section>
    <section class="shop" id="produtos"><div class="shop-heading"><div><span class="eyebrow">Escolhas da Paty</span><h2>Encontre seu presente</h2><p>Pequenos detalhes, grandes momentos.</p></div></div><div class="filters"><input class="search" id="search" type="search" placeholder="Buscar flores, plantas, presentes..." aria-label="Buscar produtos"><div id="categories" class="filters" style="margin:0"></div></div><div class="grid" id="products"></div></section>
  </main>
  <footer class="footer">Paty Flores · Feito com carinho, para estar perto.</footer>
  <div class="notice" id="notice" role="status"></div>
  <div class="overlay" id="overlay" aria-hidden="true"><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title"><div class="drawer-head"><h2 id="cart-title">Sua sacola</h2><button class="close" id="close-cart" aria-label="Fechar sacola">×</button></div><div id="cart-items"></div><div class="total"><span>Total</span><span id="cart-total">R$ 0,00</span></div><form class="checkout-form" id="checkout"><input name="name" placeholder="Seu nome" required maxlength="100"><input name="email" type="email" placeholder="Seu e-mail" required maxlength="200"><input name="phone" type="tel" placeholder="Seu telefone" required maxlength="30"><button id="checkout-button" type="submit">Finalizar pedido</button></form></aside></div>
  <script>
    const money = value => new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'}).format(value);
    const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
    let products = [];
    let category = 'Todas';
    let cart = JSON.parse(localStorage.getItem('paty-cart') || '{}');
    const notice = text => { const element=document.getElementById('notice'); element.textContent=text; element.classList.add('show'); setTimeout(()=>element.classList.remove('show'),2400); };
    const saveCart = () => { localStorage.setItem('paty-cart', JSON.stringify(cart)); renderCart(); };
    function renderProducts(){
      const query=document.getElementById('search').value.trim().toLocaleLowerCase('pt-BR');
      const visible=products.filter(item=>(category==='Todas'||item.category===category)&&`${item.name} ${item.description}`.toLocaleLowerCase('pt-BR').includes(query));
      document.getElementById('products').innerHTML=visible.length?visible.map(item=>`<article class="product"><div class="product-art ${escapeHtml(item.color)}"><span aria-hidden="true">${escapeHtml(item.symbol)}</span></div><div class="product-info"><span class="category">${escapeHtml(item.category)}</span><h3>${escapeHtml(item.name)}</h3><p class="description">${escapeHtml(item.description)}</p><div class="product-bottom"><span class="price">${money(item.price)}</span><button class="add" data-add="${escapeHtml(item.id)}" ${item.stock<1?'disabled':''}>${item.stock<1?'Indisponivel':'Adicionar +'}</button></div><div class="stock">${item.stock>0?`${item.stock} disponiveis`:'Avise quando voltar'}</div></div></article>`).join(''):'<p class="empty">Nao encontramos produtos para essa busca.</p>';
      document.querySelectorAll('[data-add]').forEach(button=>button.addEventListener('click',()=>{const item=products.find(product=>product.id===button.dataset.add);if(!item)return;cart[item.id]=(cart[item.id]||0)+1;saveCart();notice(`${item.name} adicionado a sacola.`)}));
    }
    function renderCategories(){
      const names=['Todas',...new Set(products.map(item=>item.category))];
      document.getElementById('categories').innerHTML=names.map(name=>`<button class="filter ${category===name?'active':''}" data-category="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('');
      document.querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>{category=button.dataset.category;renderCategories();renderProducts()}));
    }
    function renderCart(){
      const lines=Object.entries(cart).map(([id,quantity])=>({item:products.find(product=>product.id===id),quantity})).filter(line=>line.item&&line.quantity>0);
      const count=lines.reduce((sum,line)=>sum+line.quantity,0);
      const total=lines.reduce((sum,line)=>sum+line.item.price*line.quantity,0);
      document.getElementById('cart-count').textContent=count;
      document.getElementById('cart-total').textContent=money(total);
      document.getElementById('cart-items').innerHTML=lines.length?lines.map(({item,quantity})=>`<div class="cart-line"><div><strong>${escapeHtml(item.name)}</strong><small>${money(item.price)} cada</small></div><div class="quantity"><button data-change="${escapeHtml(item.id)}" data-step="-1" aria-label="Remover um">−</button><span>${quantity}</span><button data-change="${escapeHtml(item.id)}" data-step="1" aria-label="Adicionar um" ${quantity>=item.stock?'disabled':''}>+</button></div></div>`).join(''):'<p class="cart-empty">Sua sacola esta esperando por flores.</p>';
      document.querySelectorAll('[data-change]').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.change;cart[id]=(cart[id]||0)+Number(button.dataset.step);if(cart[id]<=0)delete cart[id];saveCart()}));
      document.getElementById('checkout-button').disabled=!lines.length;
    }
    const overlay=document.getElementById('overlay');
    document.getElementById('open-cart').addEventListener('click',()=>{overlay.classList.add('open');overlay.setAttribute('aria-hidden','false')});
    function closeCart(){overlay.classList.remove('open');overlay.setAttribute('aria-hidden','true')}
    document.getElementById('close-cart').addEventListener('click',closeCart);
    overlay.addEventListener('click',event=>{if(event.target===overlay)closeCart()});
    document.addEventListener('keydown',event=>{if(event.key==='Escape')closeCart()});
    document.getElementById('search').addEventListener('input',renderProducts);
    document.getElementById('checkout').addEventListener('submit',async event=>{
      event.preventDefault();
      const button=document.getElementById('checkout-button');button.disabled=true;
      const form=new FormData(event.currentTarget);
      try{
        const response=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:form.get('name'),email:form.get('email'),phone:form.get('phone'),items:Object.entries(cart).map(([productId,quantity])=>({productId,quantity}))})});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||'Nao foi possivel finalizar o pedido.');
        cart={};saveCart();event.currentTarget.reset();closeCart();notice(`Pedido ${result.orderId} recebido. Obrigada!`);await loadProducts();
      }catch(error){notice(error.message)}finally{button.disabled=!Object.keys(cart).length}
    });
    async function loadProducts(){const response=await fetch('/api/products');products=await response.json();renderCategories();renderProducts();renderCart()}
    loadProducts().catch(()=>notice('Nao foi possivel carregar os produtos. Atualize a pagina.'));
  </script>
</body>
</html>"""


def connect_database():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    with connect_database() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                price REAL NOT NULL CHECK (price >= 0),
                category TEXT NOT NULL,
                stock INTEGER NOT NULL CHECK (stock >= 0),
                color TEXT NOT NULL,
                symbol TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                customer_name TEXT NOT NULL,
                customer_email TEXT NOT NULL,
                customer_phone TEXT NOT NULL,
                total REAL NOT NULL,
                items_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        product_count = connection.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if product_count == 0:
            connection.executemany(
                """INSERT INTO products
                (id, name, description, price, category, stock, color, symbol)
                VALUES (:id, :name, :description, :price, :category, :stock, :color, :symbol)""",
                INITIAL_PRODUCTS,
            )


def get_products():
    with connect_database() as connection:
        rows = connection.execute(
            "SELECT id, name, description, price, category, stock, color, symbol FROM products ORDER BY rowid"
        ).fetchall()
    return [dict(row) for row in rows]


class StoreHandler(BaseHTTPRequestHandler):
    server_version = "PatyFlores/1.0"

    def send_json(self, value, status=200):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 32_768:
                raise ValueError("A requisicao esta vazia ou e grande demais.")
            value = json.loads(self.rfile.read(length))
            if not isinstance(value, dict):
                raise ValueError("O formato do pedido e invalido.")
            return value
        except (ValueError, json.JSONDecodeError, UnicodeDecodeError) as error:
            raise ValueError("Os dados enviados sao invalidos.") from error

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/":
            body = PAGE.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path == "/api/products":
            self.send_json(get_products())
        else:
            self.send_json({"error": "Pagina nao encontrada."}, 404)

    def do_POST(self):
        if urlparse(self.path).path != "/api/orders":
            self.send_json({"error": "Pagina nao encontrada."}, 404)
            return
        try:
            payload = self.read_json()
            name = str(payload.get("name", "")).strip()
            email = str(payload.get("email", "")).strip()
            phone = str(payload.get("phone", "")).strip()
            items = payload.get("items")
            if not name or len(name) > 100 or "@" not in email or len(email) > 200 or not phone or len(phone) > 30:
                raise ValueError("Preencha nome, e-mail e telefone validos.")
            if not isinstance(items, list) or not 1 <= len(items) <= 50:
                raise ValueError("Adicione ao menos um produto a sacola.")
            quantities = {}
            for item in items:
                if not isinstance(item, dict):
                    raise ValueError("Os produtos enviados sao invalidos.")
                product_id = item.get("productId")
                quantity = item.get("quantity")
                if not isinstance(product_id, str) or not isinstance(quantity, int) or isinstance(quantity, bool) or not 1 <= quantity <= 99:
                    raise ValueError("A quantidade de um produto e invalida.")
                quantities[product_id] = quantities.get(product_id, 0) + quantity
            if any(quantity > 99 for quantity in quantities.values()):
                raise ValueError("A quantidade maxima por produto e 99.")
        except ValueError as error:
            self.send_json({"error": str(error)}, 400)
            return

        try:
            with connect_database() as connection:
                connection.execute("BEGIN IMMEDIATE")
                purchased = []
                total = 0.0
                for product_id, quantity in quantities.items():
                    product = connection.execute(
                        "SELECT id, name, price, stock FROM products WHERE id = ?", (product_id,)
                    ).fetchone()
                    if product is None:
                        raise ValueError("Um dos produtos nao esta mais disponivel.")
                    if product["stock"] < quantity:
                        raise ValueError(f"Estoque insuficiente para {product['name']}.")
                    connection.execute(
                        "UPDATE products SET stock = stock - ? WHERE id = ?", (quantity, product_id)
                    )
                    line_total = round(product["price"] * quantity, 2)
                    total += line_total
                    purchased.append(
                        {"productId": product_id, "name": product["name"], "quantity": quantity, "price": product["price"]}
                    )
                cursor = connection.execute(
                    """INSERT INTO orders
                    (customer_name, customer_email, customer_phone, total, items_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)""",
                    (name, email, phone, round(total, 2), json.dumps(purchased, ensure_ascii=False), datetime.now(timezone.utc).isoformat()),
                )
                order_id = cursor.lastrowid
            self.send_json({"orderId": order_id, "total": round(total, 2)}, 201)
        except ValueError as error:
            self.send_json({"error": str(error)}, 400)
        except sqlite3.Error:
            self.send_json({"error": "Nao foi possivel salvar o pedido. Tente novamente."}, 500)

    def log_message(self, format_string, *args):
        print(f"{self.address_string()} - {format_string % args}")


def main():
    initialize_database()
    server = ThreadingHTTPServer((HOST, PORT), StoreHandler)
    print(f"Paty Flores esta no ar em http://{HOST}:{PORT}")
    print(f"Banco de dados local: {DATABASE}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()