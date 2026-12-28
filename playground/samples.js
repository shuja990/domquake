const SAMPLES = {
  shop: {
    name: 'Tea shop',
    html: `<!doctype html><html lang="en"><head><style>
body{margin:0;font:15px/1.5 Georgia,serif;color:#20302a;background:#f7faf7}
.site-header{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:center;padding:14px 20px;background:#1f4d3a;color:#fff}
.site-header a{color:#fff;text-decoration:none}.logo{font-size:20px;font-weight:bold;margin-right:auto}.nav-link{margin-left:14px}
main{padding:20px}h1{font-size:24px;margin:0 0 14px}h2{font-size:17px;margin:0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}
.card{background:#fff;border:1px solid #c9d8cf;border-radius:8px;padding:12px}.price{margin:2px 0 10px;color:#5a6d63}
.btn{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #1f4d3a;background:#fff;color:#1f4d3a;cursor:pointer}
.btn-primary{background:#1f4d3a;color:#fff}.newsletter{margin-top:22px;padding:14px;background:#e3eee7;border-radius:8px;display:grid;gap:8px;justify-items:start}
input[type=email]{font:inherit;padding:7px;border:1px solid #87a294;border-radius:6px}
</style></head><body><div id="root"><div class="css-9x2l1p">
<header class="css-1q8v2k site-header"><a href="/" class="logo">Kettle and Leaf</a><nav aria-label="Main"><a class="nav-link" href="/teas">Teas</a><a class="nav-link" href="/teapots">Teapots</a><a class="nav-link" href="/login">Sign In</a></nav></header>
<main><h1>Loose leaf teas</h1><div class="grid">
<article class="card"><h2>Assam</h2><p class="price">£6.50</p><button class="btn btn-primary" data-testid="add-to-cart">Add to cart</button></article>
<article class="card"><h2>Darjeeling</h2><p class="price">£8.00</p><button data-start class="btn btn-primary" data-testid="add-to-cart">Add to cart</button></article>
<article class="card"><h2>Earl Grey</h2><p class="price">£5.75</p><button class="btn btn-primary" data-testid="add-to-cart">Add to cart</button></article></div>
<form class="newsletter" action="/subscribe"><h2>Tea news</h2><label for=":r3:">Email</label><input id=":r3:" type="email" name="email" placeholder="you@example.com"><label><input type="checkbox" name="offers"> Send me offers</label><button class="btn css-77aq0z" type="submit" data-testid="subscribe">Subscribe</button></form>
</main></div></div></body></html>`,
  },
  team: {
    name: 'Team table',
    html: `<!doctype html><html lang="en"><head><style>
body{margin:0;font:15px/1.5 system-ui,sans-serif;color:#1c1c28;background:#fff}
.bar{display:flex;gap:18px;padding:14px 20px;border-bottom:1px solid #ddd}.bar a{color:inherit;text-decoration:none}main{padding:20px}
h1{font-size:22px;margin:0 0 4px}.sub{margin:0 0 16px;color:#666}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #e4e4ea}
.badge{background:#ece9ff;color:#4431a8;border-radius:99px;padding:2px 10px;font-size:13px}.btn{font:inherit;padding:5px 11px;border:1px solid #bbb;border-radius:6px;background:#fff}.danger{color:#b3261e;border-color:#e3aaa6}
</style></head><body><div id="app"><nav class="bar"><a href="/home">Home</a><a href="/team">Team</a><a href="/billing">Billing</a></nav>
<main><h1>Team</h1><p class="sub">3 people can sign in</p><table class="table"><thead><tr><th>Name</th><th>Role</th><th>Actions</th></tr></thead><tbody>
<tr><td>Amara Obi</td><td><span class="badge">Owner</span></td><td><button class="btn edit">Edit</button> <button class="btn danger">Remove</button></td></tr>
<tr><td>Jonas Weber</td><td><span class="badge">Member</span></td><td><button class="btn edit">Edit</button> <button class="btn danger" data-start>Remove</button></td></tr>
<tr><td>Priya Nair</td><td><span class="badge">Member</span></td><td><button class="btn edit">Edit</button> <button class="btn danger">Remove</button></td></tr>
</tbody></table></main></div></body></html>`,
  },
  login: {
    name: 'Sign in form',
    html: `<!doctype html><html lang="en"><head><style>
body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#22201d;background:#efe7dd}
.css-1f2k9q{max-width:330px;margin:36px auto;background:#fff;padding:26px;border-radius:14px}h1{margin:0 0 16px;font-size:25px}
.css-8d2mxa{display:grid;gap:4px;margin-bottom:14px}.css-8d2mxa input{font:inherit;padding:9px;border:1px solid #b5aba0;border-radius:8px;width:100%;box-sizing:border-box}
.css-k3v7zp{font:inherit;width:100%;padding:10px;border:0;border-radius:8px;background:#c2410c;color:#fff}.row{display:block;margin-bottom:14px}a{color:#9a3412;display:inline-block;margin-top:14px}
</style></head><body><div id="__next"><div class="css-1f2k9q"><h1>Welcome back</h1><form>
<div class="css-8d2mxa"><label for="mui-1">Email</label><input id="mui-1" type="email" name="email" placeholder="name@company.com"></div>
<div class="css-8d2mxa"><label for="mui-2">Password</label><input id="mui-2" type="password" name="password"></div>
<label class="row"><input type="checkbox" name="remember"> Remember me</label><button data-start class="css-k3v7zp" type="submit"><span class="css-lbl42x">Sign In</span></button></form><a href="/forgot">Forgot your password?</a></div></div></body></html>`,
  },
};
