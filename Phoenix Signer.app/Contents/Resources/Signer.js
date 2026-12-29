ObjC.import("Cocoa");
const sa = Application.currentApplication();
sa.includeStandardAdditions = true;
const LANGUAGE_CODES=["auto","es","en","pt","it","fr","zh","ru","de","ja","ko"];
const LANGUAGE_NAMES=["","Español","English","Português","Italiano","Français","简体中文","Русский","Deutsch","日本語","한국어"];
let languageChoice="auto", activeLanguage="es", translations={};
function systemLanguage(){
  try{
    const prefs=$.NSLocale.preferredLanguages;
    const first=String(ObjC.unwrap(prefs.objectAtIndex(0))).toLowerCase().split(/[-_]/)[0];
    return LANGUAGE_CODES.indexOf(first)>0?first:"en";
  }catch(e){return "en";}
}
function setLanguage(choice,save){
  languageChoice=LANGUAGE_CODES.includes(choice)?choice:"auto";
  activeLanguage=languageChoice==="auto"?systemLanguage():languageChoice;
  if(save){try{sa.doShellScript("/usr/bin/defaults write local.signer.phoenix Language -string "+quote(languageChoice));}catch(e){}}
}
function initializeLanguage(res){
  try{
    const file=$.NSString.stringWithContentsOfFileEncodingError(res+"/Localizations.json",$.NSUTF8StringEncoding,null);
    translations=JSON.parse(ObjC.unwrap(file));
  }catch(e){translations={};}
  let choice="auto";
  try{choice=sa.doShellScript("/usr/bin/defaults read local.signer.phoenix Language").trim();}catch(e){}
  setLanguage(choice,false);
}
function t(s){const dict=translations[activeLanguage]||{};return Object.prototype.hasOwnProperty.call(dict,s)?dict[s]:s;}
function localizedLabel(s){
  const pieces=String(s).split(" | ");
  if(pieces.length===3){
    const suffix=pieces[2].indexOf(" — ");
    if(suffix>=0)pieces[2]=t(pieces[2].slice(0,suffix))+pieces[2].slice(suffix);
    else pieces[2]=t(pieces[2]);
    pieces[1]=t(pieces[1]);return pieces.join(" | ");
  }
  return t(s);
}
function localizedMessage(message){
  const dict=translations[activeLanguage]||{};
  return String(message).split(/\r\n|\r|\n/).map(line=>{
    if(Object.prototype.hasOwnProperty.call(dict,line))return dict[line];
    for(const prefix of ["ESTADO: ","RESULTADO: "]){
      if(line.startsWith(prefix))return t(prefix.trim())+" "+localizedMessage(line.slice(prefix.length));
    }
    for(const prefix of ["Recuperación manual:","No se pudo restaurar automáticamente; respaldo conservado en"]){
      if(line.startsWith(prefix))return t(prefix)+line.slice(prefix.length);
    }
    if(line.includes(" | "))return localizedLabel(line);
    return line;
  }).join("\n");
}
function nativeDialog(message,options){
  const buttons=options.buttons||["Cerrar"];
  const defaults=options.defaultButton||buttons[buttons.length-1];
  const result=sa.displayDialog(localizedMessage(message),{withTitle:"Phoenix Signer",buttons:buttons.map(t),defaultButton:t(defaults)});
  const selected=buttons.find(b=>t(b)===result.buttonReturned);
  return {buttonReturned:selected||buttons[0]};
}
function languageTitles(){return [t("Automático (macOS)")].concat(LANGUAGE_NAMES.slice(1));}
function nativeChoose(entries,options){
  const names=languageTitles();
  const selection=sa.chooseFromList(names,{withTitle:"Phoenix Signer",withPrompt:t("Idioma"),defaultItems:[names[LANGUAGE_CODES.indexOf(languageChoice)]]});
  if(selection&&selection[0])setLanguage(LANGUAGE_CODES[names.indexOf(String(selection[0]))],true);
  const shown=entries.map(localizedLabel);
  const picked=sa.chooseFromList(shown,{withTitle:"Phoenix Signer",withPrompt:t(options.withPrompt),defaultItems:[shown[0]]});
  if(!picked)return false;
  const idx=shown.indexOf(String(picked[0]));
  return idx<0?false:[entries[idx]];
}

let themeResources="";
let themeApp=null;
let modalTarget=null;
const ivory=$.NSColor.colorWithCalibratedRedGreenBlueAlpha(1,.94,.89,1);
const warm=$.NSColor.colorWithCalibratedRedGreenBlueAlpha(.99,.8,.61,1);
function initializeTheme(res){
  themeResources=res;
  themeApp=$.NSApplication.sharedApplication;
  themeApp.setActivationPolicy($.NSApplicationActivationPolicyRegular);
  themeApp.finishLaunching;
  const icon=$.NSImage.alloc.initWithContentsOfFile(res+"/PhoenixBlueprint.icns");
  if(icon)themeApp.applicationIconImage=icon;
  try {
    ObjC.registerSubclass({name:"PhoenixSignerModalTarget",superclass:"NSObject",methods:{"pressed:":{types:["void",["id"]],implementation:function(sender){$.NSApplication.sharedApplication.stopModalWithCode(Number(sender.tag));}}}});
    modalTarget=$.PhoenixSignerModalTarget.alloc.init;
  } catch(e){modalTarget=null;}
}
function addWatermark(view,width,height){
  const mark=$.NSImageView.alloc.initWithFrame($.NSMakeRect(width-180,70,150,113));
  mark.image=$.NSImage.alloc.initWithContentsOfFile(themeResources+"/DiscordWatermark.png");
  mark.imageScaling=$.NSImageScaleProportionallyUpOrDown;view.addSubview(mark);
}
function themedWindow(width,height,heading){
  const win=$.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0,0,width,height),$.NSWindowStyleMaskTitled,$.NSBackingStoreBuffered,false);
  win.title="Phoenix Signer";
  win.releasedWhenClosed=false;
  win.appearance=$.NSAppearance.appearanceNamed("NSAppearanceNameDarkAqua");
  win.center;
  const view=win.contentView;
  const bg=$.NSImageView.alloc.initWithFrame($.NSMakeRect(0,0,width,height));
  bg.image=$.NSImage.alloc.initWithContentsOfFile(themeResources+"/BlueprintBackground.png");bg.imageScaling=$.NSImageScaleAxesIndependently;view.addSubview(bg);
  addWatermark(view,width,height);
  const mark=$.NSImageView.alloc.initWithFrame($.NSMakeRect(20,height-76,56,56));
  mark.image=$.NSImage.alloc.initWithContentsOfFile(themeResources+"/PhoenixMark.png");mark.imageScaling=$.NSImageScaleProportionallyUpOrDown;view.addSubview(mark);
  const label=$.NSTextField.labelWithString(t(heading));label.font=$.NSFont.boldSystemFontOfSize(20);label.textColor=ivory;label.frame=$.NSMakeRect(92,height-54,width-116,28);view.addSubview(label);
  return win;
}
function bodyText(view,message,x,y,w,h){
  const scroll=$.NSScrollView.alloc.initWithFrame($.NSMakeRect(x,y,w,h));
  scroll.drawsBackground=false;scroll.hasVerticalScroller=true;scroll.borderType=$.NSNoBorder;
  const field=$.NSTextView.alloc.initWithFrame($.NSMakeRect(0,0,w-16,h));
  field.editable=false;field.selectable=true;field.drawsBackground=false;
  field.font=$.NSFont.systemFontOfSize(13);field.textColor=ivory;
  field.string=String(message);field.verticallyResizable=true;field.horizontallyResizable=false;
  field.textContainer.widthTracksTextView=true;
  scroll.documentView=field;view.addSubview(scroll);
}
function modalButtons(win,buttons,defaultButton,width){
  const view=win.contentView;
  let x=width-20;
  for(let i=buttons.length-1;i>=0;i--){
    const label=buttons[i];const shown=t(label);const w=Math.max(92,shown.length*9+30);x-=w;
    const b=$.NSButton.alloc.initWithFrame($.NSMakeRect(x,16,w,34));
    b.title=shown;b.bezelStyle=$.NSBezelStyleRounded;b.target=modalTarget;b.action="pressed:";b.tag=i+1;
    if(label===defaultButton){b.keyEquivalent="\r";win.defaultButtonCell=b.cell;}
    if(label==="Cancelar"||label==="Más tarde"||label==="Cerrar")b.keyEquivalent="\u001b";
    view.addSubview(b);x-=8;
  }
}
function showModal(win){
  win.makeKeyAndOrderFront(null);themeApp.activateIgnoringOtherApps(true);
  try{return Number(themeApp.runModalForWindow(win));}finally{win.orderOut(null);}
}
function themedDialog(message,options){
  if(!modalTarget)return nativeDialog(message,options);
  let win=null;
  try{
    const buttons=options.buttons||["Cerrar"];
    const heading=String(message).startsWith("No se pudo")?"No se pudo completar":String(message).includes("¿Abrió")?"Comprobar funcionamiento":"Phoenix Signer";
    const width=640,height=Math.min(430,Math.max(220,150+Math.ceil(localizedMessage(message).length/64)*18));
    win=themedWindow(width,height,heading);
    bodyText(win.contentView,localizedMessage(message),25,64,width-50,height-151);
    modalButtons(win,buttons,options.defaultButton||buttons[buttons.length-1],width);
    const r=showModal(win);
    return {buttonReturned:buttons[r-1]||buttons[0]};
  }catch(e){if(win)try{win.orderOut(null);}catch(_){};return nativeDialog(message,options);}
}
function themedChoose(entries,options){
  if(!modalTarget)return nativeChoose(entries,options);
  while(true){
    let win=null;
    try{
      const width=720,height=345;
      win=themedWindow(width,height,"Elegí una instalación");
      const langLabel=$.NSTextField.labelWithString(t("Idioma"));
      langLabel.font=$.NSFont.systemFontOfSize(13);langLabel.textColor=warm;langLabel.frame=$.NSMakeRect(24,240,160,24);win.contentView.addSubview(langLabel);
      const langPop=$.NSPopUpButton.alloc.initWithFramePullsDown($.NSMakeRect(190,234,275,34),false);
      languageTitles().forEach(e=>langPop.addItemWithTitle(e));
      langPop.selectItemAtIndex(LANGUAGE_CODES.indexOf(languageChoice));win.contentView.addSubview(langPop);
      const langApply=$.NSButton.alloc.initWithFrame($.NSMakeRect(480,234,216,34));
      langApply.title=t("Aplicar idioma");langApply.bezelStyle=$.NSBezelStyleRounded;langApply.target=modalTarget;langApply.action="pressed:";langApply.tag=3;win.contentView.addSubview(langApply);
      const hint=$.NSTextField.labelWithString(t("Seleccioná la build de Phoenix que querés comprobar."));
      hint.font=$.NSFont.systemFontOfSize(13);hint.textColor=warm;hint.frame=$.NSMakeRect(24,193,width-48,26);win.contentView.addSubview(hint);
      const pop=$.NSPopUpButton.alloc.initWithFramePullsDown($.NSMakeRect(24,150,width-48,34),false);
      entries.forEach(e=>pop.addItemWithTitle(localizedLabel(e)));pop.selectItemAtIndex(0);win.contentView.addSubview(pop);
      bodyText(win.contentView,t("Se comprobará únicamente la instalación elegida. Si su firma ya es válida, no se modificará nada."),24,63,width-48,74);
      modalButtons(win,["Cancelar","Continuar"],"Continuar",width);
      const result=showModal(win);
      const langIndex=Number(langPop.indexOfSelectedItem);
      if(result===3){setLanguage(LANGUAGE_CODES[langIndex],true);continue;}
      if(result===2){setLanguage(LANGUAGE_CODES[langIndex],true);const chosen=Number(pop.indexOfSelectedItem);return chosen>=0&&chosen<entries.length?[entries[chosen]]:false;}
      return false;
    } catch(e){if(win)try{win.orderOut(null);}catch(_){};return nativeChoose(entries,options);}
  }
}

function quote(v){return "'" + v.replace(/'/g,"'\\''") + "'";}
function confirmTest(res,target){
  const cmd="/bin/bash "+quote(res+"/sign.sh");
  let record=themedDialog("La firma tiene un respaldo temporal pendiente. Abrí la aplicación para comprobar el funcionamiento.",{withTitle:"Phoenix Signer",buttons:["Más tarde","Revertir","Abrir para probar"],defaultButton:"Abrir para probar"});
  let answer=record.buttonReturned;
  if(answer==="Abrir para probar"){
    sa.doShellScript("/usr/bin/open "+quote(target));
    record=themedDialog("Comprobá Discord. ¿Abrió y funciona correctamente? Si no, cerralo por completo antes de revertir.",{withTitle:"Phoenix Signer",buttons:["Más tarde","No, revertir","Sí, funciona"],defaultButton:"Sí, funciona"});
    answer=record.buttonReturned;
  }
  if(answer==="Sí, funciona"){
    themedDialog(sa.doShellScript(cmd+" --discard "+quote(target)),{withTitle:"Phoenix Signer",buttons:["Cerrar"],defaultButton:"Cerrar"});
  }else if(answer==="Revertir"||answer==="No, revertir"){
    const confirm=themedDialog("Cerrá la aplicación por completo antes de restaurar. Se recuperará la copia anterior.",{withTitle:"Phoenix Signer",buttons:["Más tarde","Restaurar"],defaultButton:"Restaurar"});
    if(confirm.buttonReturned==="Restaurar")themedDialog(sa.doShellScript(cmd+" --restore "+quote(target)+" 2>&1"),{withTitle:"Phoenix Signer",buttons:["Cerrar"],defaultButton:"Cerrar"});
  }
}
function versionOf(target){
  try{return sa.doShellScript("/usr/libexec/PlistBuddy -c "+quote("Print :CFBundleShortVersionString")+" "+quote(target+"/Contents/Info.plist")).trim();}catch(e){return "versión desconocida";}
}
function appLabel(target){
  const name=target.split("/").pop();
  const ver=versionOf(target);
  const source=target.startsWith("/Applications/")?"Applications":target.includes("/Library/Application Support/")?"Copia interna":target.includes("/Downloads/")?"Descargas":"Otra ubicación";
  return name+" | "+ver+" | "+source;
}
function runSigner(argv) {
  const res=argv[0];
  initializeLanguage(res);
  initializeTheme(res);
  const paths=sa.doShellScript("/bin/bash " + quote(res+"/detect.sh")).trim().split(/\r\n|\r|\n/).map(v=>v.trim()).filter(Boolean);
  const entries=paths.map((item,index)=>(index+1)+". "+appLabel(item)+" — "+item);
  const other="Elegir otra ubicación…";
  entries.push(other);
  const pick=themedChoose(entries,{withTitle:"Phoenix Signer",withPrompt:"Elegí la instalación de Phoenix; también podés buscar otra ubicación.",defaultItems:[entries[0]]});
  if(!pick) return;
  const chosen=String(pick[0]);
  let target;
  if(chosen===other){
    const selectedFile=sa.chooseFile({withPrompt:t("Seleccioná el archivo .app de Phoenix"),ofType:["com.apple.application-bundle"]});
    const customPath=String(selectedFile);
    target=sa.doShellScript("/bin/bash "+quote(res+"/detect.sh")+" --check "+quote(customPath)).trim();
    if(!target){themedDialog("No se encontró una build de Phoenix válida.",{withTitle:"Phoenix Signer",buttons:["Cerrar"]});return;}
  }else{
    const chosenIndex=entries.indexOf(chosen);
    if(chosenIndex<0||chosenIndex>=paths.length)return;
    target=paths[chosenIndex];
  }
  if(!target||/[\r\n]/.test(target)){themedDialog("La ruta elegida no es válida. No se modificó nada.",{withTitle:"Phoenix Signer",buttons:["Cerrar"]});return;}
  const backupCommand="/bin/bash "+quote(res+"/sign.sh")+" --has-backup "+quote(target);
  if(sa.doShellScript(backupCommand).trim()==="yes"){confirmTest(res,target);return;}
  const app=$.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyRegular);
  app.finishLaunching;
  const appIcon=$.NSImage.alloc.initWithContentsOfFile(res+"/PhoenixBlueprint.icns");
  if(appIcon)app.applicationIconImage=appIcon;
  const window=$.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0,0,570,280),$.NSWindowStyleMaskTitled|$.NSWindowStyleMaskMiniaturizable,$.NSBackingStoreBuffered,false);
  window.title="Phoenix Signer";
  window.appearance=$.NSAppearance.appearanceNamed("NSAppearanceNameDarkAqua");
  window.center;
  const view=window.contentView;
  const bgView=$.NSImageView.alloc.initWithFrame($.NSMakeRect(0,0,570,280));
  bgView.image=$.NSImage.alloc.initWithContentsOfFile(res+"/BlueprintBackground.png");
  bgView.imageScaling=$.NSImageScaleAxesIndependently;view.addSubview(bgView);
  addWatermark(view,570,280);
  const logoView=$.NSImageView.alloc.initWithFrame($.NSMakeRect(24,185,72,72));
  logoView.image=$.NSImage.alloc.initWithContentsOfFile(res+"/PhoenixMark.png");
  logoView.imageScaling=$.NSImageScaleProportionallyUpOrDown;view.addSubview(logoView);
  const ivory=$.NSColor.colorWithCalibratedRedGreenBlueAlpha(1,0.94,0.89,1);
  const warm=$.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.99,0.8,0.61,1);
  const muted=$.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.83,0.7,0.67,1);
  const title=$.NSTextField.labelWithString("Phoenix Signer");
  title.font=$.NSFont.boldSystemFontOfSize(20);title.textColor=ivory;title.frame=$.NSMakeRect(105,225,440,28);view.addSubview(title);
  const subtitle=$.NSTextField.labelWithString(t("Firma local de Phoenix"));
  subtitle.font=$.NSFont.systemFontOfSize(13);subtitle.textColor=warm;subtitle.frame=$.NSMakeRect(105,194,440,22);view.addSubview(subtitle);
  const pathLabel=$.NSTextField.labelWithString(localizedLabel(appLabel(target)));
  pathLabel.font=$.NSFont.systemFontOfSize(13);pathLabel.textColor=ivory;pathLabel.frame=$.NSMakeRect(24,143,522,24);view.addSubview(pathLabel);
  const state=$.NSTextField.labelWithString(t("Comprobando la firma..."));
  state.font=$.NSFont.systemFontOfSize(13);state.textColor=warm;state.frame=$.NSMakeRect(24,107,522,22);view.addSubview(state);
  const bar=$.NSProgressIndicator.alloc.initWithFrame($.NSMakeRect(24,75,522,14));
  bar.style=$.NSProgressIndicatorStyleBar;bar.indeterminate=true;view.addSubview(bar);bar.startAnimation(null);
  const foot=$.NSTextField.labelWithString(t("Firma local: solo se cierra la app elegida si hace falta."));
  foot.textColor=muted;foot.frame=$.NSMakeRect(24,40,522,22);view.addSubview(foot);
  window.makeKeyAndOrderFront(null);
  app.activateIgnoringOtherApps(true);
  const dir=sa.doShellScript("/usr/bin/mktemp -d /tmp/signer.XXXXXX");
  const log=dir+"/log";
  sa.doShellScript("/usr/bin/touch "+quote(log));
  const handle=$.NSFileHandle.fileHandleForWritingAtPath(log);
  const task=$.NSTask.alloc.init;
  task.launchPath="/bin/bash";task.arguments=[res+"/sign.sh",target];task.standardOutput=handle;task.standardError=handle;
  let out="";
  try {
    task.launch;
    while(task.running){
      $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.15));
      const text=$.NSString.stringWithContentsOfFileEncodingError(log,$.NSUTF8StringEncoding,null);
      if(text){out=ObjC.unwrap(text);const stages=out.split("\n").filter(x=>x.startsWith("ESTADO: "));if(stages.length)state.stringValue=t(stages[stages.length-1].slice(8));}
    }
    task.waitUntilExit;handle.closeFile;
    const text=$.NSString.stringWithContentsOfFileEncodingError(log,$.NSUTF8StringEncoding,null);
    if(text) out=ObjC.unwrap(text);
    bar.stopAnimation(null);bar.indeterminate=false;bar.minValue=0;bar.maxValue=100;
    const passed=Number(task.terminationStatus)===0;
    bar.doubleValue=passed?100:0;
    const result=out.split("\n").filter(x=>x.startsWith("RESULTADO: ")).pop();
    state.stringValue=t(passed?(result?result.slice(11):"Firma verificada"):"La firma no pudo completarse");
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.15));
    const message=passed?(result?result.slice(11):"Firma local verificada."):"No se pudo verificar la firma:\n"+out.slice(-1400);
    if(passed && sa.doShellScript(backupCommand).trim()==="yes"){
      window.orderOut(null);
      confirmTest(res,target);
    }else {
      if(passed){
        const resultDialog=themedDialog(message+"\n\n"+appLabel(target)+"\n"+target,{withTitle:"Phoenix Signer",buttons:["Cerrar","Abrir"],defaultButton:"Abrir"});
        if(resultDialog.buttonReturned==="Abrir"){
          window.orderOut(null);
          sa.doShellScript("/usr/bin/open "+quote(target));
          const test=themedDialog("¿Abrió y funciona correctamente?\n\n"+appLabel(target),{withTitle:"Phoenix Signer",buttons:["Más tarde","No funciona","Sí, funciona"],defaultButton:"Sí, funciona"});
          if(test.buttonReturned==="No funciona")themedDialog("La firma ya era válida y no se modificó la app. No hay cambios que revertir. El fallo de apertura tiene otra causa.",{withTitle:"Phoenix Signer",buttons:["Cerrar"],defaultButton:"Cerrar"});
          if(test.buttonReturned==="Sí, funciona")themedDialog("Prueba confirmada. La firma estaba válida y no se hicieron cambios.",{withTitle:"Phoenix Signer",buttons:["Cerrar"],defaultButton:"Cerrar"});
        }
      }else themedDialog(message+"\n\n"+target,{withTitle:"Phoenix Signer",buttons:["Cerrar"],defaultButton:"Cerrar"});
    }
  } finally {
    window.orderOut(null);
    try {sa.doShellScript("/bin/rm -rf "+quote(dir));}catch(e){}
  }
}

function run(argv){try{return runSigner(argv);}catch(e){themedDialog(String(e),{withTitle:"Phoenix Signer",buttons:["Cerrar"],defaultButton:"Cerrar"});}}
