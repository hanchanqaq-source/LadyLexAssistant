package io.ladylex.assistant;

import java.util.*;
import java.util.regex.Pattern;
import org.json.JSONObject;

/** Typed evidence only. Text read from the screen never supplies the command to execute. */
final class DailyPage {
    private static final Pattern BLOCK=Pattern.compile(
        "支付|购买|充值|兑换|钻石|立即|立刻|加速|消耗|扣除|不足|重置次数|使用道具|使用快速|快速修|需要道具|付费|免费次数|"+
        "网络|重试|重连|账号|密码|公告|协议|登录|退出|邮件|私信|验证码|隐私|删除|分解|放弃|锁定|服务器|中止远征");
    final JSONObject page;
    final List<Inspection.Line> rows;
    DailyPage(JSONObject source)throws Exception{page=source;rows=Daily.lines(source);}
    boolean has(String pattern){
        Pattern p=Pattern.compile(pattern);
        for(Inspection.Line r:rows)if(p.matcher(r.text).find())return true;
        return false;
    }
    boolean safe(){return safeExcept(null);}
    boolean safeExcept(Inspection.Line reward){return safeExcept(reward,null);}
    boolean safeExcept(Inspection.Line reward,Inspection.Line other){
        for(Inspection.Line r:rows)if(r!=reward&&r!=other&&BLOCK.matcher(r.text).find())return false;
        return true;
    }
    boolean plain(){return safe()&&!has("确认|确定|是否|取消|警告|继续使用|弹窗");}
    int count(String text){
        int n=0;
        for(Inspection.Line r:rows)if(r.text.equals(text)&&r.score>=.86)n++;
        return n;
    }
    Inspection.Line only(String text,int xMin,int yMin,int xMax,int yMax){
        Inspection.Line result=null;
        for(Inspection.Line r:rows){
            if(!r.text.equals(text)||r.x<xMin||r.x>xMax||r.y<yMin||r.y>yMax)continue;
            if(result!=null||r.score<.87)return null;
            result=r;
        }
        return result;
    }
    boolean at(String text,int x,int y){
        return only(text,x-62,y-38,x+62,y+38)!=null;
    }
    static final class Candidate {
        final String key;
        final int x,y;
        Candidate(String k,int a,int b){key=k;x=a;y=b;}
        boolean same(Candidate other){return other!=null&&x==other.x&&y==other.y&&key.equals(other.key);}
    }
    // Caller independently checks the five task tabs before dispatch.
    Candidate prize(){
        if(!plain()||has("一键领取|领取全部|选择奖励|领取成功"))return null;
        for(int y=230;y<900;y+=270){
            Inspection.Line claim=only("领取奖励",1500,y+45,1645,y+108);
            if(claim==null||claim.score<.92)continue;
            String title=null,objective=null;
            for(Inspection.Line r:rows){
                if(r.x>1370&&Math.abs(r.y-y)<135&&r!=claim)return null;
                if(r.x<440||r.x>565)continue;
                if(Math.abs(r.y-y)<32&&r.text.startsWith("任务目标")){
                    if(r.score<.85||objective!=null)return null;
                    objective=r.text;
                }
                if(Math.abs(r.y-y+82)<29){
                    if(r.score<.85||title!=null)return null;
                    title=r.text;
                }
            }
            if(title!=null&&objective!=null)return new Candidate(title+"\n"+objective,1680,y+105);
        }
        return null;
    }
    // The blue header has three decorative arrows. Read only the two
    // characters and require the task list, verified columns and one OK.
    String receipt(String title){return receipt(title,false);}
    String receipt(String title,boolean tool){return receipt(title,tool,false);}
    String receipt(String title,boolean tool,boolean torch){return receipt(title,tool,torch,false);}
    String receipt(String title,boolean tool,boolean torch,boolean plan){
        if(tool&&torch||plan&&(tool||torch))return null;
        boolean single=tool&&only("燃料",622,488,670,529)!=null;
        Inspection.Line item=tool?only("快速修理工具",902,488,1040,533):null;
        if(single&&item==null){
            for(Inspection.Line r:rows)
                if(r.x>=902&&r.x<=1013&&r.y>=488&&r.y<=532&&r.score>=.90&&
                   r.text.contains("修理")&&"快速修理工具".contains(r.text))item=r;
        }
        if(!"获得".equals(title)||!safeExcept(item)||has("是否|取消|确定|选择奖励|需要支付|警告|再领|购买|使用|点击领取")||
                count("确认")!=1||only("确认",880,564,950,612)==null||!has("^任务目标"))return null;
        int i=0;
        for(String tab:new String[]{"全部","主线","日常","周常","限时"})
            if(!at(tab,300+248*i++,21))return null;
        StringBuilder result=new StringBuilder();
        i=0;
        String[] columns=single||plan?new String[]{"燃料","钢材"}:tool?new String[]{"钢材","铝材",""}:
            torch?new String[]{"燃料","弹药"}:new String[]{"燃料","弹药","钢材","铝材"};
        for(String label:columns){
            int x=646+164*i++;
            if(!label.isEmpty()&&only(label,x-24,488,x+24,529)==null)return null;
            String amount=null;
            for(Inspection.Line r:rows){
                if(r.x<x-5||r.x>x+88||r.y<440||r.y>486)continue;
                if(amount!=null||r.score<.90||!r.text.matches("[1-9][0-9]{0,5}"))return null;
                amount=r.text;
            }
            if(amount==null)return null;
            result.append('/').append(amount);
        }
        if(plan){
            // A single blueprint, with no count or other items beyond the two supplies.
            if(!"/200/100".contentEquals(result)||has("费用|花费|建造中|加速|修理中|完成建造|立即开发"))return null;
            Inspection.Line label=only("装备蓝图",933,488,977,529);
            if(label==null||label.score<.94)return null;
            int entries=0;
            for(Inspection.Line r:rows){
                if(r.x<576||r.x>1350||r.y<440||r.y>535)continue;
                if(r.x>=902&&r!=label)return null;
                entries++;
            }
            return entries==5?"equipment-plan"+result:null;
        }
        if(single||torch){
            // One supply reward with a scrolling name and no stack count.
            // The icon, both amounts and the second resource must also match.
            if(!"/100/100".contentEquals(result)||has("建造中|费用|加速|完成建造|建造完成|道具不足|修理中|完成修理|修理完成"))return null;
            String verb=single?"修理":"建造";
            int labels=0;
            for(Inspection.Line r:rows){
                if(r.x<902||r.x>1350||r.y<440||r.y>532)continue;
                if(r.x>1013||r.y<488||r.score<.90||r.text.length()<3||!r.text.contains(verb)||
                    !("快速"+verb+"工具").contains(r.text))return null;
                labels++;
            }
            return labels==1?(single?"repair-tool":"build-tool")+result:null;
        }
        if(tool){
            // The tool name scrolls under the icon. Its letters may fragment.
            // Accept only the complete known reward, never a repair prompt.
            if(!"/2026/2026/25".contentEquals(result))return null;
            for(Inspection.Line r:rows)
                if(r.x>1085&&r.x<1335&&r.y>=440&&r.y<=532)return null;
            return "event-tools"+result;
        }
        return result.toString();
    }
    static boolean repairIcon(android.graphics.Bitmap b){
        // Green toolbox, pale metal wrench and gold card, measured independently.
        int[][] spots={{1017,451},{1015,427},{1046,374}};
        for(int i=0;i<spots.length;i++){
            int matching=0;
            for(int x=-4;x<=4;x+=2)for(int y=-4;y<=4;y+=2){
                int rgb=b.getPixel(Math.round((spots[i][0]+x)*b.getWidth()/1920f),Math.round((spots[i][1]+y)*b.getHeight()/1080f));
                int red=rgb>>16&255,green=rgb>>8&255,blue=rgb&255;
                if(i==0?green>138&&green>red+38&&green>blue+31:i==1?red>130&&Math.abs(red-blue)<25&&
                    Math.abs(green-blue)<25:red>210&&green>147&&red>green+13&&green>blue+44)matching++;
            }
            if(matching<13)return false;
        }
        return true;
    }
    static boolean buildIcon(android.graphics.Bitmap b){
        int[][] spots={{1007,443},{1007,457},{979,394},{1046,374}};
        for(int i=0;i<spots.length;i++){
            int matching=0;
            for(int x=-4;x<=4;x+=2)for(int y=-4;y<=4;y+=2){
                int rgb=b.getPixel(Math.round((spots[i][0]+x)*b.getWidth()/1920f),Math.round((spots[i][1]+y)*b.getHeight()/1080f));
                int r=rgb>>16&255,g=rgb>>8&255,blue=rgb&255;
                if(i<2?r>175&&r>g+85&&r>blue+90:i==2?
                    r>42&&r<233&&Math.abs(r-blue)<24&&Math.abs(g-blue)<23:
                    r>210&&g>147&&r>g+13&&g>blue+44)matching++;
            }
            if(matching<14)return false;
        }
        return true;
    }
    static boolean planIcon(android.graphics.Bitmap b){
        // Three patches of rolled blue paper, a steel caliper and the gold backing.
        int[][] spots={{982,432},{997,451},{1023,442},{1034,417},{1046,374}};
        for(int i=0;i<spots.length;i++){
            int matching=0;
            for(int x=-4;x<=4;x+=2)for(int y=-4;y<=4;y+=2){
                int rgb=b.getPixel(Math.round((spots[i][0]+x)*b.getWidth()/1920f),Math.round((spots[i][1]+y)*b.getHeight()/1080f));
                int r=rgb>>16&255,g=rgb>>8&255,blue=rgb&255;
                if(i<3?blue>160&&g>r+55&&blue>g+32:i==3?
                    r>65&&r<219&&Math.abs(r-blue)<23&&Math.abs(g-blue)<23:
                    r>210&&g>147&&r>g+13&&g>blue+44)matching++;
            }
            if(matching<(i==3?9:13))return false;
        }
        return true;
    }
    String taskReward(Vision v,android.graphics.Bitmap b)throws Exception{
        if(only("确认",880,564,950,612)==null||!at("日常",795,21)||!at("周常",1044,21))return null;
        return receipt(v.strip(b,576,271,662,325,.92),repairIcon(b),buildIcon(b),planIcon(b));
    }
}
