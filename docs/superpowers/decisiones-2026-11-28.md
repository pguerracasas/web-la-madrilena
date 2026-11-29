# Decisiones tomadas durante la construcción (registro)

Copia literal de las decisiones ("Ruling") del registro de ejecución del plan, en el orden en que se tomaron. Cada una indica qué costaría si fuera errónea.

- Ruling: T2/T4 duplicate normalizarMovil/calcularTotal/evaluarSenal — Apps Script cannot import browser ES modules; parity test over shared fixtures guards drift — if wrong, two copies diverge silently only if parity test is skipped.
- Ruling: T3 sets `api: globalThis.__API__ ?? ""` in config.js — T6 depends on it and T3 owns the file — cost: trivial.
- Ruling: fechaMinima returns the Madrid date of (now + 48/72 h); a pickup that day counts as valid — spec states hours only at date granularity in the form — cost: some pickups ~<48h, acceptable for a date field.
- Ruling: package.json uses glob args ("tests/unit/*.test.mjs") instead of directory args — node 22 `--test dir/` fails — cost: test files must be named *.test.mjs (plan already does).
- Ruling: proximaHornada returns only hornadas within the next 60 min — "en el horno, sale a las…" implies imminent — cost: pill hidden earlier in the morning; trivial to widen.
- Ruling: cached `quedan` may be ≤5 min stale — server rejects agotada at submit (T4/T8) — cost: occasional "agotada" notice after showing stock.
- Task 4: Ruling (plan-mandated #3 duplicate code): real duplicate only when codigo AND normalized movil match → {ok:false, error:"duplicado", codigo, total, senal} from the existing row (no other personal fields); same codigo with different movil → {ok:false, error:"codigo_en_uso"} and client regenerates (T8 must handle) — cost: one extra client retry path.
- Task 4: Ruling (plan-mandated #4 weekly stock): quedanPieza_ counts only non-cancelled rows whose `recibido` ≥ the most recent apertura_carta instant (same parse/defaults as pedido.js) — cost: needs ultimaApertura_ helper; pieza resets weekly as the spec intends.
- Task 4: Ruling (#5): non-finite pieza.unidades fails closed for lines of the pieza id ("agotada", quedan 0).
- Task 4: Ruling: minors #6 (cap cantidad ≤ 50 per line, finite total), #8 (pagarAhora strictly true/"si"-style via esVerdadero_), #9 (limpiar_ also guards leading tab/CR), #10 (rgpd must be esVerdadero_) upgraded to Important — legal consent / payment correctness — cost: small.
- Ruling: Task 5 adds a Node test harness with fake Apps Script services (SpreadsheetApp, LockService, UrlFetchApp, PropertiesService, ContentService, MailApp, Utilities) beyond the plan syntax check — Code.gs handles real money and is otherwise only manually verifiable — cost: one extra test file.
- Task 5: Ruling: minors #3 (re-find row by codigo+movil before writes after the lock), #4 (duplicate path: no new session if estado cancelado; keep using row's own pending amount; don't replace a session with status "complete"), #5 (stop polling sessions Stripe reports "expired"), #6 (encargo tienda must be churruca/rosalia — validar_), upgraded to Important — payment tracking on a real sheet — cost: small.
- Task 5: Ruling (#7): Stripe charge amount = max(amount, 0.50) € with README note — Stripe minimum; tiny señales otherwise always fail — cost: customer pays ≤0.50 € more than 30% in rare tiny orders.
- Task 7: Ruling (finding #1 invented copy): NOT a defect — the approved GPSC plan states the club is "sin cuotas" (free) and new members get "una cañita de bienvenida" (deck slide 42; spec 5.4 Club welcome card "tu cañita te espera"). Copy stands.
- Task 7: Ruling: minors "hero meta columns run together on mobile" and "screenshots 6.7 MB" upgraded into the fix round — visible first-screen polish / repo weight — cost: small.
- Task 8: Ruling: minors #1 (lock sheet close/edits during send), #2 (agotada notice invisible when bandeja empties), #3 (rotate codigo when lines change after an unconfirmed send), #4 (double-submit test must assert === 1), #6 (hard-coded "48 horas" wrong in temporada), #8-partial (reuse fechaLarga from pedido.js; "(no registrado en la web)" via a mensajeWhatsApp option, not regex) upgraded to Important — order integrity / user-visible correctness before Task 9 grows the file — cost: one round.
- Ruling: edited order after unconfirmed send gets a new code → possibly two rows in the sheet — accepted; staff see both and the WhatsApp message carries the current code — cost: occasional duplicate row to cancel.
- Task 9: Ruling: minors #2 (server duplicado of an already-paid row must return pagado:true and client must not say "Señal pendiente"), #4 (limpiarBandeja requires server codigo), #6 (remember server-imposed señal/pago_previo in the sheet state) upgraded to Important — customer-facing money correctness — cost: small, touches apps-script/Code.gs.
- Task 10: Ruling: reward tiers ARE in the approved plan (GPSC deck slide 42 'con 4 sellos, regalo; con 8, Maestro 1874'; Familia 1874; sorpresa del obrador primer finde de mes ≥12 €) and in approved maqueta C — must be shown on the club page (fix round).
- Task 10: Ruling: minors cumple-today rejected/UTC and missing max on date input upgraded (user-facing bug, cheap); multi-error announcement deferred.
- Task 11: Ruling: (1) server must store empresa notas (allergies) — add 'notas' column to Empresas in Code.gs + limpiar_ + code.test; (2) semanal message reads 'cada viernes desde el 4 de diciembre' (no repeated weekday); (3) add format photo names (desayuno, reunion, celebracion) to images/README and optional foto in CONFIG.desayunos — fix round.
- Task 12: Ruling: foto column inconsistency (bare 'milhojas' works on encargos but not inicio) is a real cross-page bug — fix in T12 fix round with one shared resolver in js/lib (bare name → images/productos/<name>), update manual accordingly. Accepted: theme-color per page; secret scan pattern; 404 inline base loader.
- Task 12: Ruling (Important 1): spec 5.7 fixes the rules "≥48 h cancel → señal refunded; no-show → señal not refunded"; only "cancel <48 h" and "full prepayment + no-show" are undecided. Align condiciones.html and the manual to exactly that.
- Task 12: Ruling: minors #1 (Stripe search route), #2 (orphan-row cause wording), #3 (note refund in notas), #5 (README checklist: JSON-LD url/telephone/raster logo) upgraded — staff-facing accuracy, cheap. #4 not a defect (Churruca 3 = oficina per deck).
- Ruling: final #5 — remove public accion=cliente (pago_previo oracle); the server already imposes the señal and the client shows "Falta pagar la señal" — cost: pago_previo customers learn about the señal only after pressing send.
- Ruling: final #6 — pieza stock counts and caps only lines whose fecha is the Saturday or Sunday right after the latest apertura_carta; other dates of the same product are unlimited — cost: none vs spec (pieza is a weekend thing).
- Ruling: final #1 — duplicate = same codigo + same movil + same fecha + same lineas_json among rows with recibido within 30 days; any other codigo match → codigo_en_uso; codes older than 30 days are reusable — cost: tiny chance two concurrent identical orders merge (intended).
- Ruling: final #2 — new columns importe_cobrado and pago_tipo (senal|total) written when the Stripe session is created; resends reuse them; replies/message/email/manual use them.
- Final: parked — pieza gap Mon→Thu 12:00 (next weekend uncapped until apertura) — Ruling: real, small exposure (staff confirm every order; carta changes Thursday); follow-up: count next weekend when the counted Sunday < fechaMinima.
- Final: parked — ponerEncargo_ full-read fallback may pick an old row after a 30-day code reuse (≈1/10 000 and row moved) — Ruling: real, very rare; follow-up: prefer the latest/within-30-days match.

## Mejoras menores aplazadas

- Task 2: minor (deferred): normalizarMovil accepts any 9 digits (e.g. 123456789)
- Task 2: minor (deferred): calcularTotal doesn't guard 0/negative/NaN cantidad
- Task 2: minor (deferred): codigoPedido tests only regex-match (should pin exact values)
- Task 2: minor (deferred): fixtures lack multi-motivo case (order of motivos unpinned for parity) and float-rounding case
- Task 2: minor (deferred): ventanaCarta untested for wrap-around/accents; mensajeWhatsApp malformed fecha
- Task 3: minor (deferred): cargarDatos returns respaldo by reference (mutation risk); missing payload keys not defaulted from respaldo; some untested paths (consultar timeout/non-2xx, cache boundary)
- Task 4: minor (deferred): estado "Cancelado"/trailing space not normalized; agotada can return negative quedan; dead helper in logica.test.mjs:330-331; parity tests for unusual settings use one order; interleaved producto/cantidad check order
- Task 5: minor (deferred): GET-time insertSheet first-run race; fake GAS fidelity (no lock exclusion, no coercion); untested paths (expired-session duplicate, Stripe GET failure on duplicate, multi-row alEditar, Horno day names, notas injection for empresa/encargo); Code.gs > 500 lines (split Stripe.gs/Hoja.gs later)
- Task 5: minor (deferred): verificar/revisar re-find by codigo+row movil (blank movil → first codigo match) — prefer stripe_session; 0,50 € minimum not reflected in stored/returned senal_importe and could exceed total for full payment of <0,50 € orders; header read per call; case-different headers duplicated
- Task 6: minor (deferred): 404 <base href="/"> breaks under github.io project subpath until custom domain; menu no focusout-close, main#contenido lacks tabindex=-1; optimizer emits duplicate 960/1600 webp for narrow sources (srcset widths inaccurate); imagen ratio not CSS-validated; harness caches failed browser launch
- Task 7: minor (deferred): aria-live estado re-announced every 60 s; tienda estado/carta label go stale on long-open page; full re-render on data arrival (flicker); "Quedan N de 0" guard; no partial-data tests
- Task 7: minor (deferred): 14px test uses a fixed informative selector list; no test that seal names fit circles at 320px
- Task 8: minor (deferred): focus lost when "+" disables itself; nombre.trim on non-string; fotoDe accepts http://; respaldo-catalog drop when API down; codigo_en_uso+timeout ≈10 s; aspect-ratio !important; move bandeja/response logic into js/lib with unit tests
- Task 8: minor (deferred): huella hashes nombre/movil/notas (pseudonymous, stored in localStorage); focus fallback edge with empty aviso
- Task 9: minor (deferred): orphaned unpaid rows when switching payment mode after Stripe (document in manual-despacho, T12); "Pagado con tarjeta: total" when server charged only señal on expired-session resend; pago-ok amount from stored data; encargos.js 994 lines → split
- Task 9: minor (deferred): esUrlPago doesn't require url.port === ""
- Task 10: minor (deferred): only first field error reachable/announced when several fail; second CTA dropped (accepted).
- Task 10: minor (deferred): mockups/final/inicio-*.jpg stale (no 4/8 teaser line) — retake in T12
- Task 11: minor (deferred): field errors not announced beyond first; live calculator re-announced per keystroke; unknown validacion campos untested. Upgraded into fix round: .gracias__sello 12.8px decorative (<13px rule).
- Task 12: minor (deferred): 404 document.write; LCP measurement not reproducible; README names Samuel (per spec)
- Task 12: minor (deferred): manual example description "Señal encargo" vs "Encargo" for full prepayment
