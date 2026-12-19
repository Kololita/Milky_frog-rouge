"""Run with Python Playwright and Edge: python tools/verify_xbox.py <local Vite URL>."""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge", args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1100, "height": 720})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
        window.pad = {id:'Xbox test', mapping:'standard', connected:true, index:0,
          axes:[0,0,0,0], buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
        navigator.getGamepads = () => [window.pad];
        window.sample = indices => new Promise(resolve=>{
          pad.buttons.forEach((b,i)=>{ b.pressed=indices.includes(i); b.value=+b.pressed; });
          requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)));
        });
    """)
    base = sys.argv[1].rstrip("/")
    page.goto(base + "/?profile")
    page.wait_for_function("window.naiwaProfile && !document.querySelector('#startup-loading')", timeout=90000)
    evaluate = page.evaluate

    def sample(*keys):
        evaluate("keys => sample(keys)", list(keys))

    def tap(key):
        sample(key)
        sample()

    def mode():
        return evaluate("document.body.classList.contains('xbox')")

    evaluate("pad.axes=[.06,.08,0,0]")
    sample()
    assert not mode()
    evaluate("pad.axes=[.7,0,0,0]")
    sample()
    assert mode()
    page.keyboard.press("w")
    sample()
    assert not mode()
    evaluate("pad.axes=[0,0,0,0]")
    page.click("#home-practice")
    sample()
    for key in (3, 1):
        sample(7)
        sample(7, key)
        sample()
        assert evaluate("naiwaProfile.movementState().dodge == null")
    assert evaluate("[...document.querySelectorAll('.battle-shortcuts kbd')].slice(-2).map(x=>x.textContent)") == ["RT+Y", "RT+B"]
    tap(13)
    assert evaluate("document.activeElement.id") == "equipment-add"
    tap(0)
    tap(0)
    tap(5)
    tap(4)
    tap(0)
    assert page.locator(".assembly-piece").count() == 1
    tap(6)
    assert page.locator(".assembly-piece").count() == 0
    tap(1)
    evaluate("window.pad=null")
    page.wait_for_selector("#settings-dialog[open]")
    assert not mode()

    # Isolate dispatch from combat cooldowns and energy requirements.
    page.route("**/pad-test", lambda route: route.fulfill(
        content_type="text/html", body='<button id="settings-close"></button>'))
    page.goto(base + "/pad-test")
    evaluate("""async()=>{
        const {createXbox}=await import('/src/xbox.js');
        localStorage.setItem('naiwa-xbox-v1',JSON.stringify({buttons:{KeyE:3,KeyF:1,Mouse0:10}}));
        window.log=[];
        window.input=createXbox({scene:()=>'fight',send:(...args)=>log.push(args),
          lesson:()=>false,look(){},reset(){}});
        let time=0;
        window.poll=(...keys)=>{
          pad.buttons.forEach((b,i)=>{b.value=+keys.includes(i);b.pressed=!!b.value});
          input.poll(time+=16);
        };
        poll(); poll(3); poll(); poll(1); poll();
    }""")
    assert evaluate("log.length") == 0
    evaluate("poll(7,3);poll(7);poll();poll(7);poll(7,1);poll();poll(7);poll()")
    assert evaluate("log.filter(e=>e[1]).map(e=>e[0])") == ["KeyE","ShiftLeft","KeyF","ShiftLeft"]
    assert evaluate("log[3][2] && !log.at(-1)[2]")
    assert evaluate("input.bindings({}).Mouse0") == "LS"
    page.click("#pad-open")
    page.click("[data-bind=KeyE]")
    evaluate("poll(7);poll(7,2);poll()")
    assert evaluate("input.bindings({}).KeyE") == "RT+X"
    page.click("[data-bind=Mouse0]")
    evaluate("poll(4);poll()")
    assert page.locator(".conflict").count() == 2
    assert not errors, errors
    browser.close()
    print("Xbox controls verified")
