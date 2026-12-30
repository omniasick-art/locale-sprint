/* Optional end-to-end smoke test: npm install -D playwright or use installed playwright. */
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
(async()=>{
 const port=18787,server=spawn(process.execPath,['src/node.mjs'],{env:{...process.env,PORT:String(port),GENRANK_API_KEY:''},stdio:'ignore'});
 let browser;
 try{
 for(let i=0;i<30;i++){try{await fetch('http://localhost:'+port);break}catch{await new Promise(r=>setTimeout(r,200))}}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://localhost:'+port);await page.getByRole('button',{name:'시장 조사 시작 →'}).click();
 await page.getByRole('link',{name:'Skincare →'}).click();await page.getByText('900 단어',{exact:true}).waitFor();
 await page.screenshot({path:'test/workbench-desktop.png',fullPage:true});
 await page.locator('#budget').fill('200');assert.match(await page.locator('#used').innerText(),/200 \/ 200/);
 const checkbox=page.locator('.complete:not([disabled])').first();await checkbox.check();assert.match(await page.locator('#complete-count').innerText(),/^1 \/ /);
 await page.reload();assert.ok(await page.locator('.complete:checked').first().count());await page.locator('#budget').fill('650');
 const downloadP=page.waitForEvent('download');await page.getByRole('button',{name:'작업지시서 · MD ↓'}).click();const download=await downloadP;assert.equal(download.suggestedFilename(),'localization-sprint.md');const md=await fs.readFile(await download.path(),'utf8');assert.match(md,/가상 샘플/);assert.match(md,/650 단어/);
 const csvP=page.waitForEvent('download');await page.getByRole('button',{name:'작업표 · CSV ↓'}).click();assert.equal((await csvP).suggestedFilename(),'localization-sprint.csv');
 await page.locator('.exclude').first().check();assert.match(await page.locator('.task').first().locator('.alloc').innerText(),/배정 없음/);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test/workbench-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 assert.deepEqual(errors,[]);console.log('Browser workflow: desktop/mobile, allocation, checks, local state, CSV/MD exports OK');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
