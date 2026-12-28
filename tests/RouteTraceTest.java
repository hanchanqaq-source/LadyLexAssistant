package io.ladylex.assistant;

public final class RouteTraceTest {
    private static void check(boolean ok){
        if(!ok)throw new AssertionError("route observations do not match settled battles");
    }
    public static void main(String[] args){
        RouteTrace trace=new RouteTrace("7-4");
        check(trace.note(0).isEmpty());
        trace.scout("EDDCHH");
        check(trace.note(1).isEmpty());
        trace.report(1);
        trace.report(1);
        trace.scout("EDDBAA");trace.report(2);
        trace.scout("EEDBAH");trace.report(3);
        trace.scout("EPABAB");
        RouteTrace resumed=new RouteTrace("7-4");
        resumed.restore(trace.save());
        resumed.report(4);
        resumed.scout("EEEBAA");resumed.report(5);
        check(resumed.note(5).equals(" · 推测战斗点 B→E→D→E→D"));
        check(resumed.note(4).isEmpty());
        RouteTrace shortcut=new RouteTrace("2-6");
        shortcut.scout("CEDDBA");
        shortcut.scout("FFCEAH");shortcut.report(1);
        check(shortcut.note(1).equals(" · 推测战斗点 M"));
        shortcut.scout("CE_DBA");shortcut.report(2);
        check(shortcut.note(2).equals(" · 推测战斗点 M→?"));
        for(String ambiguous:new String[]{"FEEDBA","CCBAAA","FFDBAA","FFEDBA","EEFDHH","",null,"___AAA","EEEBAA"}){
            RouteTrace other=new RouteTrace("7-5");
            other.scout(ambiguous);other.report(1);
            check(other.note(1).isEmpty());
            other.scout("EEEEHH");other.report(2);
            check(other.note(2).equals(" · 推测战斗点 ?→O"));
        }
        RouteTrace uncertain=new RouteTrace("7-4");
        uncertain.restore("bad");
        uncertain.scout("FFFDDP");uncertain.report(3);
        check(uncertain.note(3).equals(" · 推测战斗点 ?→?→J"));
        RouteTrace wrong=new RouteTrace("8-1");
        wrong.restore(trace.save());
        wrong.scout("EEEBAA");wrong.report(1);
        check(wrong.note(1).isEmpty());
        System.out.println("Route evidence verified");
    }
}
