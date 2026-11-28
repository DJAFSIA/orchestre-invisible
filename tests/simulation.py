"""Test de bout en bout sans caméra : on remplace MediaPipe par des mains synthétiques.
Usage : pip install playwright && playwright install chromium && python tests/simulation.py"""
import pathlib, shutil, sys
from playwright.sync_api import sync_playwright
ROOT = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
CHROME = shutil.which('google-chrome') or shutil.which('chromium')
MOCK = r"""
window.__res = {multiHandLandmarks: [], multiHandedness: []};
window.Hands = class { constructor(){ } setOptions(){} onResults(cb){ this.cb = cb; }
  async send(){ await new Promise(r=>setTimeout(r,30)); this.cb(window.__res); } };
// main synthétique : cx en coordonnées brutes, d[f] = profondeur voulue (largeurs de paume), dy = décalage du bras
window.mkHand = (cx, d, dy=0) => {
  const lm = Array.from({length:21}, () => ({x:cx, y:0.6+dy, z:0}));
  const fx = [cx+0.09, cx+0.06, cx+0.0, cx-0.06, cx-0.10];   // pouce..auriculaire (brut)
  const S = 0.16*640;                                          // largeur paume en px (5→17)
  lm[0] = {x:cx, y:0.85+dy, z:0};
  const mcp=[2,5,9,13,17];
  for (let f=0; f<5; f++){
    const my = (f===0?0.66:0.6)+dy;
    lm[mcp[f]] = {x:fx[f], y:my, z:0};
    lm[mcp[f]+1] = {x:fx[f], y:my+0.3*d[f]*S/480, z:0};
    lm[mcp[f]+2] = {x:fx[f], y:my+0.6*d[f]*S/480, z:0};
    lm[mcp[f]+3] = {x:fx[f], y:my+d[f]*S/480 + (Math.random()-0.5)*0.002, z:0};
  }
  lm[5].x = cx+0.06; lm[17].x = cx-0.10;
  return lm;
};
window.setPose = (dl, dr, dy=0) => { window.__res = {multiHandLandmarks:[mkHand(0.7, dl, dy), mkHand(0.3, dr, dy)], multiHandedness:[{label:'Right'},{label:'Left'}]}; };
"""
DOWN=[0.45]*5; UP=[0.10]*5
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(permissions=['camera']); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK)
    pg.goto(ROOT)
    pg.click('#start'); pg.wait_for_timeout(1500)
    pg.evaluate(f"setPose({DOWN},{DOWN})"); pg.click('#calib')
    pg.wait_for_timeout(3700); pg.evaluate(f"setPose({UP},{UP})"); pg.wait_for_timeout(3800)
    print('status après calib :', pg.inner_text('#status'))
    def press(hand, f, depth, dy=0, label=''):
        dl=list(UP); dr=list(UP)
        (dr if hand=='R' else dl)[f]=depth
        pg.evaluate(f"setPose({UP},{UP},{dy})"); pg.wait_for_timeout(500)
        pg.evaluate(f"setPose({dl},{dr},{dy})"); pg.wait_for_timeout(150)
        note=pg.inner_text('#big'); pg.evaluate(f"setPose({UP},{UP},{dy})"); pg.wait_for_timeout(300)
        print(f'{label:<38} -> note: {note or "(rien)"}')
        return note
    ok = [bool(press('R',1,0.45,0,'index D, appui complet (table)')),
          bool(press('R',1,0.30,0,'index D, appui court (60 % course)')),
          bool(press('L',4,0.45,0,'auriculaire G')),
          bool(press('R',1,0.45,-0.15,'index D, bras levé de 15 % (air)'))]
    # bras qui bouge sans plier les doigts : ne doit rien jouer
    pg.evaluate(f"setPose({UP},{UP},0)"); pg.wait_for_timeout(400)
    pg.evaluate(f"setPose({UP},{UP},0.12)"); pg.wait_for_timeout(150)
    arm = pg.inner_text('#big')
    print(f'{"bras qui descend, doigts levés":<38} -> note: {arm or "(rien)"}')
    ok.append(not arm)
    pg.evaluate(f"setPose({DOWN},{DOWN})"); pg.wait_for_timeout(200)
    print('kw/kx/ky :', pg.eval_on_selector('#kw','e=>e.value'), pg.eval_on_selector('#kx','e=>e.value'), pg.eval_on_selector('#ky','e=>e.value'))
    print('erreurs JS :', errs)
    b.close()
    ok.append(not errs)
    print('RÉSULTAT :', 'OK' if all(ok) else 'ÉCHEC', f'({sum(ok)}/{len(ok)})')
    sys.exit(0 if all(ok) else 1)
