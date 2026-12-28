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
    boolean receipt(){
        if(!safe()||has("是否|取消|确定|选择奖励|需要支付|警告|再领|购买")||count("确认")!=1||
                only("确认",844,523,1040,705)==null)return false;
        for(String s:new String[]{"燃料","弹药","钢材","铝材"})if(count(s)<1)return false;
        int titles=0;
        for(Inspection.Line r:rows)
            if(r.text.startsWith("获得")&&r.x>520&&r.x<790&&r.y>245&&r.y<310&&r.score>.88)titles++;
        return titles==1;
    }
}
