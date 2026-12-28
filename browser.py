from pathlib import Path
from playwright.sync_api import sync_playwright
from shutil import which
import json, os

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=None if os.getenv("GITHUB_ACTIONS") else which("chromium"))
    t=browser.new_page(viewport={"width":360,"height":780})
    t.set_default_timeout(8000)
    errors=[]
    t.on("pageerror",lambda e: errors.append(str(e)))
    t.route("http://localhost/**",lambda r:r.fulfill(content_type="text/html",body=Path("index.html").read_text()))
    t.goto("http://localhost/")
    t.on("dialog",lambda d:d.accept())
    for width in [320, 390, 768, 1280]:
        t.set_viewport_size({"width":width,"height":780})
        assert t.evaluate("document.body.scrollWidth <= innerWidth")
    t.set_viewport_size({"width":360,"height":780})
    t.select_option("select[aria-label=出題数]","5問")
    t.click(".primary")
    t.click(".choice")
    t.reload()
    t.click(".primary")
    assert t.locator(".choice:disabled").count()==3
    t.evaluate("""()=>{
       db.h={};db.run=null;limit=10
       let visited=new Set()
       for(let set=0;set<Math.ceil(seed.length/10);set++){
          start()
          for(let i=0;i<db.run.ids.length;i++){
            const id=db.run.ids[i]
            visited.add(id)
            document.querySelectorAll('.choice')[db.run.orders[i].indexOf(1)].click()
            if(document.querySelector('.right').textContent!==find(id).answer)throw Error('answer')
            document.querySelector('.quiz .primary').click()
          }
          document.querySelector('.quiz .primary').click()
       }
       if(visited.size!==seed.length)throw Error('coverage')
    }""")
    t.click('nav button:nth-child(2)')
    t.click('.primary')
    for field,val in dict(subject='語学',prompt='赤は？',answer='red',wrong1='blue',wrong2='white',explanation='赤色').items():
        t.fill('[name='+field+']',val)
    t.click('form .primary')
    assert t.locator('.item').count()==49
    t.fill('input[type=search]','赤は？')
    assert t.locator(".item").count()==1
    t.click('.item button')
    t.fill('[name=prompt]','赤色は？')
    t.click('form .primary')
    t.click('nav button:last-child')
    with t.expect_download() as down:
        t.get_by_text('バックアップを保存').click()
    backup=down.value.path()
    assert len(json.loads(backup.read_text())['rows'])==49
    t.click('nav button:nth-child(2)')
    t.fill('input[type=search]','赤色は？')
    t.click('.item button')
    t.get_by_text('削除',exact=True).click()
    assert t.locator('.item').count()==48
    t.click('nav button:last-child')
    t.locator('[type=file]').nth(1).set_input_files(backup)
    t.wait_for_function('db.rows.length===49')
    t.evaluate("""()=>{const fresh={...seed[0],id:49,prompt:"テスト問題",subject:"理科"};importData(Engine.csv([fresh]),"csv");if(db.rows.length!==50)throw Error("csv")}""")
    t.evaluate("""()=>{
      const legacy={h:{0:{n:1,ok:0,streak:0,due:1,t:1}},run:{ids:[0,1,2],orders:[[1,2,3],[2,1,3],[3,2,1]],answers:[4],pos:0,cat:-1}}
      importData(JSON.stringify(legacy),'legacy')
      go(0);quiz()
      if(!document.querySelector('.right')||db.h[0].n!==1)throw Error('legacy')
    }""")
    t.evaluate("""()=>{
      const saved=JSON.stringify(db)
      const unchanged=()=>{if(JSON.stringify(db)!==saved) throw Error("partial import")}
      for(const [kind,text] of [
        ["backup","{}"],
        ["legacy",JSON.stringify({h:{999:{}},run:null})],
        ["csv",Engine.csv([{...seed[0],prompt:"conflict"}])]
      ]){
        let rejected=false
        try {importData(text,kind)} catch(e){rejected=true}
        if(!rejected)throw Error("invalid file accepted: "+kind)
        unchanged()
      }
      const count=db.h[0].n
      answer(1)
      if(db.h[0].n!==count)throw Error("duplicate scoring")
    }""")
    assert not errors,errors
    print('PASS all questions, editing, backup restore and legacy history')
    browser.close()
