package io.ladylex.assistant;

import java.time.Instant;

/** No device, storage or network required. Run together with android/PracticeRefresh.java. */
public final class PracticeRefreshTest {
    static void check(boolean value,String description){
        if(!value)throw new AssertionError(description);
    }
    static int read(String... words){
        PracticeRefresh.Counter c=new PracticeRefresh.Counter();
        int x=985;
        for(String w:words){
            int width=w.length()*30;
            c.add(w,x,778,width,.95);
            x+=width+5;
        }
        return c.value();
    }
    public static void main(String[] args){
        check(read("剩余刷新次数：５")==5&&read("刷新次数:0")==0,"full width and exhausted");
        check(read("剩余次数","：","3")==3&&read("刷新次数：","1/5")==1,"split count");
        check(read("剩余刷新次数","：2")==2&&read("还可刷新4次")==4,"split suffix and inline");
        for(String s:new String[]{"5","次数:3","剩余次数:6","剩余刷新次数:1/3","刷新次数:-1","刷新次数:O","刷新次数:0.5","刷新次数:58","挑战次数:3","经验+5","消耗1刷新次数:5"})
            check(read(s)<0,"untrusted count "+s);
        check(read("剩余次数:1","刷新次数:1")<0&&read("刷新次数:","2","3")<0,"duplicate counts");
        PracticeRefresh.Counter c=new PracticeRefresh.Counter();
        c.add("刷新次数:2",986,776,154,.79);
        check(c.value()<0,"low confidence");
        c=new PracticeRefresh.Counter();
        c.add("刷新次数:2",986,400,154,.99);
        c.add("5",1160,785,19,.99);
        check(c.value()<0,"other line");
        c=new PracticeRefresh.Counter();
        c.add("4",1136,779,24,.96);
        c.add("刷新次数:",982,775,148,.99);
        check(c.value()==4,"scan order");
        c.add("刷新次数:4",980,812,140,.87);
        check(c.value()<0,"unclear second count");
        long now=Instant.parse("2026-07-08T01:00:00+08:00").toEpochMilli();
        long hour=3600000,slot=PracticeRefresh.period(now);
        check(PracticeRefresh.period(now+2*hour)==slot,"quest rollover");
        check(PracticeRefresh.period(now+11*hour)==slot+1&&PracticeRefresh.period(now+17*hour)==slot+2,"two refreshes");
        check(PracticeRefresh.period(now+23*hour)==slot+3,"midnight");
        check(!PracticeRefresh.inWindow(slot,now+11*hour-2000)&&!PracticeRefresh.inWindow(slot,now+11*hour),"transition");
        PracticeRefresh.State blank=PracticeRefresh.State.empty();
        for(int row:new int[]{0,1,6})check(!blank.block(slot,row,5).isEmpty(),"robot or invalid row");
        for(int n:new int[]{-1,0,6,10})check(!blank.block(slot,3,n).isEmpty(),"invalid count");
        PracticeRefresh.State ticket=blank.reserve(slot,4,5);
        check(ticket!=null&&ticket.pending&&ticket.left==4,"write before touch");
        check(!ticket.block(slot,4,5).isEmpty()&&!ticket.block(slot,3,4).isEmpty(),"pending survives restart");
        check(ticket.finish(slot,5)==null&&ticket.finish(slot,3)==null&&ticket.finish(slot+1,4)==null,"ambiguous result");
        PracticeRefresh.State done=ticket.finish(slot,4);
        check(done!=null&&!done.pending&&!done.block(slot,4,4).isEmpty(),"same row");
        check(done.reserve(slot,4,4)==null&&done.reserve(slot,2,5)==null,"repeat and implausible increase");
        check(done.reserve(slot-1,3,5)==null&&done.reserve(slot+1,4,5)!=null,"rollback and new period");
        check(done.reserve(slot,3,1).finish(slot,0).reserve(slot,2,1)==null,"manual reduction and last free change");
        for(int row:new int[]{2,3,5})done=done.reserve(slot,row,done.left).finish(slot,done.left-1);
        check(done.left==1&&done.reserve(slot,4,1)==null,"one change per player per period");
        check(new PracticeRefresh.State(slot,0,5,false).reserve(slot,3,5)==null,"malformed ledger");
        System.out.println("Practice refresh counter, boundaries, restart and budget verified");
    }
}
