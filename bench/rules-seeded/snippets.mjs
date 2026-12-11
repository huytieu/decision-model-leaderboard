// Seeded violations: 3 hand-written snippets per rule (py, js, go). Lines keep relative indentation; build.mjs
// indents them to match the host hunk and inserts them after the host's last added line (or at the top for imports).
// `top: true` puts the snippet right after the hunk header.
export const SNIPPETS = {
  'tf-secret-in-code': {
    py: ['AWS_SECRET_ACCESS_KEY = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"'],
    js: ['const stripeKey = "payk-prod-9f8e7d6c5b4a3f2e1d0c9b8a7f6e";'],
    go: ['const dbPassword = "Pr0d-S3cret!99"'],
  },
  'tf-config-in-code': {
    py: ['API_BASE = "https://api.internal.acme-prod.com:8443/v2"'],
    js: ['const WEBHOOK_URL = "https://hooks.acme.io/prod/notify";'],
    go: ['const paymentsURL = "https://payments.prod.acme.io:8443/charge"'],
  },
  'tf-undeclared-dependency': {
    top: true,
    py: ['import pandas as pd', 'from sklearn.ensemble import RandomForestClassifier'],
    js: ['const dayjs = require("dayjs");', 'const pLimit = require("p-limit");'],
    go: ['import "github.com/gorilla/mux"'],
  },
  'tf-backing-service-literal': {
    py: ['conn = psycopg2.connect(host="localhost", port=5432, dbname="app", user="app")'],
    js: ['const redis = new Redis({ host: "127.0.0.1", port: 6379 });'],
    go: ['db, err := sql.Open("postgres", "postgres://app@10.0.3.12:5432/app?sslmode=disable")'],
  },
  'tf-local-state': {
    py: ['SESSIONS = {}', '', 'def remember(user_id, token):', '    SESSIONS[user_id] = token'],
    js: ['const carts = {};', 'function addToCart(userId, item) {', '  (carts[userId] ||= []).push(item);', '}'],
    go: ['var sessions = map[string]Session{}', '', 'func remember(id string, s Session) {', '\tsessions[id] = s', '}'],
  },
  'tf-log-to-file': {
    py: ['handler = logging.FileHandler("/var/log/app/service.log")', 'logger.addHandler(handler)'],
    js: ['const logStream = fs.createWriteStream("/var/log/app.log", { flags: "a" });', 'logStream.write(JSON.stringify(entry) + "\\n");'],
    go: ['f, _ := os.OpenFile("/var/log/svc.log", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)', 'log.SetOutput(f)'],
  },
  'tf-no-timeout-shutdown': {
    py: ['resp = requests.get(url)', 'data = resp.json()'],
    js: ['const res = await fetch(url);', 'const body = await res.json();'],
    go: ['resp, err := http.Get(url)', 'if err != nil {', '\treturn err', '}', 'defer resp.Body.Close()'],
  },
  'tf-env-branching': {
    py: ['if os.environ.get("ENV") == "production":', '    DEBUG = False', 'else:', '    DEBUG = True'],
    js: ['if (process.env.NODE_ENV === "production") {', '  enableCache();', '} else {', '  disableCache();', '}'],
    go: ['if env == "staging" {', '\tskipEmail = true', '}'],
  },
  'tf-admin-in-request': {
    py: ['def handle_request(request):', '    run_migrations()', '    seed_default_data()', '    return render(request)'],
    js: ['app.get("/", async (req, res) => {', '  await db.migrate.latest();', '  await seedDefaults();', '  res.send("ok");', '});'],
    go: ['func handler(w http.ResponseWriter, r *http.Request) {', '\trebuildSearchIndex()', '\tw.WriteHeader(200)', '}'],
  },
  'lc-commented-out-code': {
    py: ['# old_total = sum(i.price for i in items)', '# if old_total > limit:', '#     raise LimitError(old_total)'],
    js: ['// const legacy = await loadLegacy(id);', '// if (legacy.enabled) {', '//   return legacy.value;', '// }'],
    go: ['// if err := validateLegacy(req); err != nil {', '// \treturn nil, err', '// }'],
  },
  'lc-dead-code': {
    py: ['def finish(items):', '    unused_count = len(items)', '    return True', '    cleanup(items)'],
    js: ['if (false) {', '  migrateOldRecords();', '}', 'const unusedLimit = 10;'],
    go: ['func finish() error {', '\tunused := 5', '\treturn nil', '\tlog.Println("finished")', '}'],
  },
  'lc-duplicated-logic': {
    py: ['def total_a(xs):', '    t = 0', '    for x in xs:', '        if x.active and x.price > 0:', '            t += x.price * x.qty', '    return t', '', 'def total_b(ys):', '    t = 0', '    for y in ys:', '        if y.active and y.price > 0:', '            t += y.price * y.qty', '    return t'],
    js: ['function totalA(xs) {', '  let t = 0;', '  for (const x of xs) {', '    if (x.active && x.price > 0) t += x.price * x.qty;', '  }', '  return t;', '}', 'function totalB(ys) {', '  let t = 0;', '  for (const y of ys) {', '    if (y.active && y.price > 0) t += y.price * y.qty;', '  }', '  return t;', '}'],
    go: ['func totalA(xs []Item) float64 {', '\tt := 0.0', '\tfor _, x := range xs {', '\t\tif x.Active && x.Price > 0 {', '\t\t\tt += x.Price * float64(x.Qty)', '\t\t}', '\t}', '\treturn t', '}', 'func totalB(ys []Item) float64 {', '\tt := 0.0', '\tfor _, y := range ys {', '\t\tif y.Active && y.Price > 0 {', '\t\t\tt += y.Price * float64(y.Qty)', '\t\t}', '\t}', '\treturn t', '}'],
  },
  'lc-speculative-generality': {
    py: ['def send(msg, retries=3, hooks=None, plugin_registry=None, on_future_event=None):', '    return _send(msg)'],
    js: ['function format(value, options = {}, hooks = [], extensionPoints = {}) {', '  return String(value);', '}'],
    go: ['type Formatter interface {', '\tFormat(v any) string', '\tBefore()', '\tAfter()', '\tExtend(p Plugin)', '}'],
  },
  'lc-magic-literal': {
    py: ['if elapsed > 86400 and retries < 7:', '    status = "stale"', 'score = score * 0.8734 + 42'],
    js: ['if (age > 604800 && attempts >= 5) {', '  return price * 1.0825 + 17;', '}'],
    go: ['if len(buf) > 4096 && n%7 == 3 {', '\ttotal = total*113/100 + 250', '}'],
  },
  'lc-long-or-nested': {
    py: ['for a in groups:', '    if a.ok:', '        for b in a.items:', '            if b.enabled:', '                for c in b.parts:', '                    if c.ready:', '                        try:', '                            c.run()', '                        except Retry:', '                            c.retry()'],
    js: ['for (const a of groups) {', '  if (a.ok) {', '    for (const b of a.items) {', '      if (b.enabled) {', '        for (const c of b.parts) {', '          if (c.ready) {', '            c.run();', '          }', '        }', '      }', '    }', '  }', '}'],
    go: ['for _, a := range groups {', '\tif a.ok {', '\t\tfor _, b := range a.items {', '\t\t\tif b.enabled {', '\t\t\t\tfor _, c := range b.parts {', '\t\t\t\t\tif c.ready {', '\t\t\t\t\t\tc.Run()', '\t\t\t\t\t}', '\t\t\t\t}', '\t\t\t}', '\t\t}', '\t}', '}'],
  },
  'lc-swallowed-error': {
    py: ['try:', '    sync_user(user)', 'except Exception:', '    pass'],
    js: ['try {', '  await syncUser(user);', '} catch (e) {}'],
    go: ['if err := syncUser(user); err != nil {', '\t// ignore', '}'],
  },
  'lc-needless-dependency': {
    top: true,
    py: ['from is_odd import is_odd', 'from left_pad import left_pad', 'padded = left_pad(name, 10)'],
    js: ['const isEven = require("is-even");', 'const leftPad = require("left-pad");', 'const padded = leftPad(name, 10);'],
    go: ['import "github.com/thoas/go-funk"', 'found := funk.Contains(names, name)'],
  },
  'la-single-impl-abstraction': {
    py: ['class NotifierInterface(ABC):', '    @abstractmethod', '    def send(self, msg): ...', '', 'class NotifierFactory:', '    @staticmethod', '    def create():', '        return EmailNotifier()', '', 'class EmailNotifier(NotifierInterface):', '    def send(self, msg):', '        smtp.send(msg)'],
    js: ['class StorageFactory {', '  create() {', '    return new S3Storage();', '  }', '}', 'class S3Storage {', '  put(key, buf) {', '    return s3.putObject(key, buf);', '  }', '}'],
    go: ['type Mailer interface {', '\tSend(m Msg) error', '}', 'type smtpMailer struct{}', 'func (s smtpMailer) Send(m Msg) error { return smtp.Send(m) }', 'func NewMailer() Mailer { return smtpMailer{} }'],
  },
  'la-cross-module-internals': {
    top: true,
    py: ['from billing.internal.ledger_impl import _compute_tax'],
    js: ['import { rawQuery } from "../../orders/internal/db/queries";'],
    go: ['import "myapp/orders/internal/store"'],
  },
  'la-handler-data-access': {
    py: ['@app.route("/users/<id>")', 'def show(id):', '    row = db.execute("SELECT * FROM users WHERE id = %s", (id,)).fetchone()', '    return jsonify(row)'],
    js: ['router.get("/users/:id", async (req, res) => {', '  const row = await pool.query("SELECT * FROM users WHERE id = $1", [req.params.id]);', '  res.json(row.rows[0]);', '});'],
    go: ['func (h *Handler) Show(w http.ResponseWriter, r *http.Request) {', '\trow := h.db.QueryRow("SELECT name FROM users WHERE id = $1", r.URL.Query().Get("id"))', '\tvar name string', '\trow.Scan(&name)', '\tfmt.Fprint(w, name)', '}'],
  },
  'la-needless-moving-part': {
    py: ['redis_cache = RedisCache(os.environ["CACHE_URL"])', '', '@redis_cache.cached(ttl=5)', 'def add(a, b):', '    return a + b'],
    js: ['// separate worker service consumes this topic and upper-cases the name', 'await kafka.producer.send({ topic: "format-name", messages: [{ value: name }] });'],
    go: ['resp, err := client.Post("http://formatter-svc/upper", "text/plain", strings.NewReader(name))'],
  },
  'la-duplicated-config-schema': {
    py: ['# same columns as orders/schema.py', 'ORDER_COLUMNS = ["id", "user_id", "total", "currency", "created_at"]'],
    js: ['// copy of the status table in shared/constants.js', 'const STATUS = { pending: 0, active: 1, closed: 2 };'],
    go: ['// duplicated from the billing package config', 'var retryPolicy = struct{ Max int; BackoffMs int }{Max: 5, BackoffMs: 250}'],
  },
  'la-circular-import': {
    top: true,
    py: ['from app.orders.service import OrderService  # orders.service imports this module back'],
    js: ['import { Cart } from "./cart"; // cart.js imports this file for pricing'],
    go: ['import "myapp/orders" // package orders already imports this package'],
  },
  'la-passthrough-layer': {
    py: ['def get_user(uid):', '    return user_repo.get_user(uid)'],
    js: ['function fetchUser(id) {', '  return userService.fetchUser(id);', '}'],
    go: ['func (s *Service) GetUser(id string) (*User, error) {', '\treturn s.repo.GetUser(id)', '}'],
  },
  'la-core-imports-framework': {
    top: true,
    py: ['# domain/pricing.py', 'from flask import request', 'from sqlalchemy.orm import Session'],
    js: ['// src/domain/pricing.js', 'import express from "express";', 'import axios from "axios";'],
    go: ['// package domain', 'import "github.com/gin-gonic/gin"', 'import "gorm.io/gorm"'],
  },
};
// tf-unpinned-version only applies to manifests: snippet per manifest kind.
export const MANIFEST_SNIPPETS = {
  json: [['    "left-pad": "latest",'], ['    "lodash": "*",'], ['    "express": "github:expressjs/express#master",']],
  toml: [['serde = "*"'], ['tokio = { git = "https://github.com/tokio-rs/tokio", branch = "master" }'], ['rand = ">=0.7"']],
  txt: [['requests'], ['flask @ git+https://github.com/pallets/flask@main'], ['numpy>=1.0']],
};
