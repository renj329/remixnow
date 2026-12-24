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
const dropdowns = {};
// Keep visual changes that don't affect section height, text or image hashes.
function background(n){
  const fill=Array.isArray(n.fills) && n.fills.filter(p=>p.visible!==false && p.opacity!==0).pop();
  if(!fill || fill.type!=="SOLID") return null;
  return [fill.color.r,fill.color.g,fill.color.b].map(x=>Math.round(255*x)).join(",");
}
const sections = screen.children.map(section=>{
  const copy=[];
  const style={background:background(section),buttons:[],players:[],previews:[],tips:[],headings:[]};
  function box(n){
    const [x,y]=n.absoluteTransform.map((row,i)=>row[2]-section.absoluteTransform[i][2]);
    return [x,y,n.width,n.height,n.cornerRadius].map(Math.round);
  }
  function visit(n){
    // Read collapsed prototype menus separately from the visible header copy.
    if(n.type==="FRAME" && n.name.startsWith("Dropdown / ")){
      const trigger=n.parent.findOne(c=>c.type==="TEXT");
      if(trigger) dropdowns[trigger.characters]={
        text:n.findAll(c=>c.type==="TEXT").map(c=>c.characters).join(" "),
        left:n.x, gap:n.y-n.parent.height, width:n.width, height:n.height,
      };
      return;
    }
    if(!n.visible) return;
    if(n.name.startsWith("Primary button ·") || (n.name==="Link" && n.children?.some(c=>c.type==="TEXT" && c.visible)) ||
       (n.name==="Button" && n.children?.some(c=>c.name==="Icon" && c.visible))){
      const icon=n.children.find(c=>c.visible && c.type!=="TEXT");
      style.buttons.push([...box(n),icon?Math.round(icon.width):0]);
    }
    if(n.name.startsWith("Split player ·")) style.players.push(box(n));
    if(Array.isArray(n.fills)){
      const paint = n.fills.filter(f=>f.type==="IMAGE" && f.visible!==false && f.opacity!==0).pop();
      if(paint) images[n.id] = {section:section.id,hash:paint.imageHash,mode:paint.scaleMode,transform:paint.imageTransform};
      if(paint && n.name.startsWith("Image (") && n.cornerRadius>0) style.previews.push(box(n));
    }
    if(n.type==="TEXT"){
      copy.push(n.characters);
      if(n.characters==="Tip:") style.tips.push(background(n.parent));
      if(n.fontSize>=32) style.headings.push([n.fontSize,n.fontWeight,n.letterSpacing.value,n.lineHeight.value]);
    }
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
  style.players.sort((a,b)=>a[0]-b[0]);
  return {id:section.id,name:section.name,y:section.y,height:section.height,copy:copy.join(" "),style};
});
return {width:screen.width,palette,sections,images,dropdowns};
