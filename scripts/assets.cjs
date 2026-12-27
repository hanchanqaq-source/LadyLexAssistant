const fs=require('node:fs'),path=require('node:path')
const icons=require('lucide'),sharp=require('sharp')
const names=`Anchor CalendarDays Compass Swords Flag Map MapPin MapPinned Shield Ship Gift Hammer Bath CookingPot
  Crosshair ListChecks Trophy Sun Moon Sunrise Clock Clock3 Check CheckCheck Circle CheckCircle2 CircleCheck CircleCheckBig
  ChevronDown ChevronRight ChevronLeft ChevronsRight ArrowUp ArrowDown ArrowRight ArrowLeft ArrowUpRight ArrowDownUp
  Search Star Heart Settings SlidersHorizontal Settings2 Monitor Smartphone RefreshCw RotateCcw Power Play Square
  X Plus Minus Timer Wrench ListFilter Box Boxes PackageOpen Coins ShoppingBag ShoppingCart Wallet Cards Layers
  Medal Target TrendingUp ChartNoAxesCombined CircleHelp BookOpen NotebookPen ScrollText Notebook TextSearch ClipboardCopy
  CloudSun Anchor CalendarCheck2 Bell BellRing ShieldCheck ShieldAlert CircleAlert CircleX TriangleAlert
  ExternalLink Download Upload Trash2 Bookmark Sparkles ScanLine Scan Eye Info Route Radar BadgeCheck
  GripVertical PenLine Pencil ClipboardList ClipboardCheck FlaskConical WandSparkles Waves Wind Snowflake Plane PlaneTakeoff
  Navigation FileText FolderOpen List ListPlus SlidersVertical Link2 Unplug PlugZap Cable KeyRound Radio CirclePlay CircleStop
  CheckSquare SquareCheck SquarePlus Cpu History HardDrive ArrowDownToLine ArrowUpFromLine ImagePlus Menu MoreHorizontal
  LayoutDashboard House PanelsTopLeft BookMarked Save CirclePlus FileUp FileDown Gauge Repeat2 Users RoundArrowRight Activity
  Gem Newspaper CircleDot ShipWheel Diamond Ticket Puzzle UserRound ClipboardPen Calculator Filter Archive Database Zap
  LifeBuoy Utensils Coffee Package SearchCheck TrendingDown BadgeDollarSign NotebookTabs Pin PinOff UserRoundCheck`.trim().split(/\s+/)
const map={}
for(const n of names)if(icons[n])map[n]=icons[n]
const render=Object.fromEntries(Object.entries(map).map(([k,parts])=>[k,parts.map(([type,props])=>'<'+type+' '+Object.entries(props).filter(([k])=>k!=='key').map(([k,v])=>k+'="'+String(v).replace(/"/g,'&quot;')+'"').join(' ')+'/>').join('')]))
fs.writeFileSync('web/icons.js','// Lucide, ISC · see docs/LUCIDE-LICENSE.txt\nwindow.ICONS='+JSON.stringify(render)+';\n')
fs.copyFileSync(path.resolve(path.dirname(require.resolve('lucide')),'../../LICENSE'),'docs/LUCIDE-LICENSE.txt')
const notices=[
  '舰R百科贡献者 · 常规海域、装备、兑换、远征、舰船、改造和舰船箱数据摘取及重组 · CC BY-NC-SA 4.0\nhttps://www.zjsnrwiki.com/\nhttps://creativecommons.org/licenses/by-nc-sa/4.0/',
  'Java Native Access 5.17.0 · Android · Apache-2.0\nhttps://github.com/java-native-access/jna/tree/5.17.0\nAPK 内附 assets/lady/jna.txt 与 jna-apache.txt',
  'Lucide\n'+fs.readFileSync('docs/LUCIDE-LICENSE.txt','utf8'),
  'MRA v3.2.7 · https://github.com/Saratoga-Official/MRA\n'+fs.readFileSync('runtime/MRA/LICENSE','utf8'),
  'MaaFramework 5.16.1 (Windows & Android, unmodified libraries)\nhttps://github.com/MaaXYZ/MaaFramework/tree/v5.16.1\n'+fs.readFileSync('runtime/MRA/python/Lib/site-packages/maafw-5.16.1.dist-info/licenses/LICENSE.md','utf8')
]
fs.writeFileSync('web/licenses.js','window.LICENSES='+JSON.stringify(notices.join('\n\n'))+';\n')
console.log('UI icons',Object.keys(render).length,'missing',names.filter(k=>!icons[k]))
async function appIcon(){
  const sizes=[16,32,48,64,128,256]
  const buffers=await Promise.all(sizes.map(w=>sharp('web/assets/emblem.svg',{density:500}).resize(w,w).png().toBuffer()))
  const header=Buffer.alloc(6+16*sizes.length)
  header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4)
  let start=header.length
  sizes.forEach((size,i)=>{
    const j=6+i*16
    header[j]=header[j+1]=size%256
    header.writeUInt16LE(1,j+4);header.writeUInt16LE(32,j+6)
    header.writeUInt32LE(buffers[i].length,j+8);header.writeUInt32LE(start,j+12)
    start+=buffers[i].length
  })
  fs.mkdirSync('android/res/drawable-nodpi',{recursive:true})
  fs.mkdirSync('windows',{recursive:true})
  fs.writeFileSync('windows/lady.ico',Buffer.concat([header,...buffers]))
  fs.writeFileSync('android/res/drawable-nodpi/icon.png',buffers[buffers.length-1])
}
appIcon().catch(e=>{console.error(e);process.exitCode=1})
