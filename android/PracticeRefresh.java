package io.ladylex.assistant;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;

/** A free change is a limited action. Never infer its availability from the time or the button. */
final class PracticeRefresh {
    private static final long HOUR=3600000L;
    static long period(long ms){
        long beijing=ms+8*HOUR;
        long hour=beijing/HOUR%24;
        return beijing/(24*HOUR)*3+(hour<12?0:hour<18?1:2);
    }
    static boolean inWindow(long slot,long now){
        return now>0&&period(now)==slot&&period(now+15000)==slot;
    }

    static final class State {
        final long slot;
        final int mask,left;
        final boolean pending;
        State(long slot,int mask,int left,boolean pending){
            this.slot=slot;this.mask=mask;this.left=left;this.pending=pending;
        }
        static State empty(){return new State(-1,0,5,false);}
        String block(long current,int row,int count){
            if(row==1)return "首位不刷新";
            if(row<2||row>5)return "位置未核实";
            if(current<=0||current<slot)return "时段待核对";
            if(slot==-1?mask!=0||left!=5||pending:
                    slot<=0||mask==0||(mask&~30)!=0||left<0||left>5-Integer.bitCount(mask))return "记录待核对";
            if(current==slot){
                if(pending)return "上次刷新待核对";
                if((mask&(1<<(row-1)))!=0)return "此位已换过";
                if(count>left)return "次数未核实";
            }
            if(count==0)return "刷新次数已用完";
            return count<1||count>5?"次数未核实":"";
        }
        State reserve(long current,int row,int count){
            if(!block(current,row,count).isEmpty())return null;
            int updated=(current==slot?mask:0)|(1<<(row-1));
            return new State(current,updated,count-1,true);
        }
        State finish(long current,int remaining){
            return pending&&slot==current&&remaining==left?new State(slot,mask,left,false):null;
        }
    }

    // Coordinates use the same 1920 x 1080 space as Arena. Only explicit labels
    // adjacent to the change button qualify. Ignore names, levels and list rows.
    static final class Counter {
        private static final Pattern LABEL=Pattern.compile(
            "(?:(?:本轮)?(?:剩余刷新次数|刷新剩余次数|剩余次数|刷新次数|可刷新次数):?|还可刷新)([0-5])(?:/5)?次?");
        private static final class Part {
            final String word;
            final double x,y,width;
            Part(String word,double x,double y,double width){this.word=word;this.x=x;this.y=y;this.width=width;}
        }
        private final List<Part> parts=new ArrayList<>();
        private boolean invalid;
        void add(String text,double x,double y,double width,double score){
            if(x<720||x>1480||y<675||y>895)return;
            String s=Normalizer.normalize(text,Normalizer.Form.NFKC).replaceAll("\\s+","");
            if(s.equals("刷新"))return;
            if(!s.matches(".*(?:次数|剩余|可刷新|刷新次).*|[:0-9/次]+"))return;
            if(parts.size()>=6||score<.91||width<1||width>450||x+width>1530)invalid=true;
            else parts.add(new Part(s,x,y,width));
        }
        int value(){
            if(invalid||parts.isEmpty())return -1;
            parts.sort(Comparator.comparingDouble(a->a.x));
            StringBuilder line=new StringBuilder();
            double right=-1;
            for(Part p:parts){
                if(Math.abs(p.y-parts.get(0).y)>14||right>=0&&(p.x<right-10||p.x>right+44))return -1;
                line.append(p.word);
                right=p.x+p.width;
            }
            Matcher m=LABEL.matcher(line);
            return m.matches()?Integer.parseInt(m.group(1)):-1;
        }
    }
}
