// Run the contents as a Figma Plugin API script through use_figma.
const page = await figma.getNodeByIdAsync("0:1");
if (page?.type !== "PAGE") throw Error("Missing website page");
await figma.setCurrentPageAsync(page);
const screen = await figma.getNodeByIdAsync("38:109");
if (screen?.type !== "FRAME" || screen.parent?.id !== page.id) throw Error("Missing RemixNow frame");
const palette = {};
for(const v of await figma.variables.getLocalVariablesAsync("COLOR")){
  if(v.variableCollectionId!=="VariableCollectionId:39:109") continue;
  const value=Object.values(v.valuesByMode)[0];
  if(!value || !("r" in value) || value.a<1) continue;
  palette[v.name.split("/").pop()]="#"+[value.r,value.g,value.b].map(c=>Math.round(c*255).toString(16).padStart(2,"0")).join("");
}
const images = {};
const sections = screen.children.map(section=>{
  const copy=[];
  function visit(n){
    if(!n.visible) return;
    if(Array.isArray(n.fills)){
      const paint = n.fills.filter(f=>f.type==="IMAGE" && f.visible!==false && f.opacity!==0).pop();
      if(paint) images[n.id] = {section:section.id,hash:paint.imageHash,mode:paint.scaleMode,transform:paint.imageTransform};
    }
    if(n.type==="TEXT") copy.push(n.characters);
    if("children" in n){
      // Freely positioned cards can have a different layer order from their reading order.
      const children = [...n.children];
      if(children.length === 2 && children.every(c=>c.name==="Figure") &&
         Math.abs(children[0].y-children[1].y)<1) children.sort((a,b)=>a.x-b.x);
      children.forEach(visit);
    }
    if(n.type==="INSTANCE" && n.name.startsWith("FAQ row")){
      const answer=Object.entries(n.componentProperties).find(([k])=>k.startsWith("Answer#"));
      if(answer) copy.push(answer[1].value);
    }
  }
  visit(section);
  return {id:section.id,name:section.name,y:section.y,height:section.height,copy:copy.join(" ")};
});
return {width:screen.width,palette,sections,images};
