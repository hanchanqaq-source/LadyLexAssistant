package io.ladylex.assistant;

/**
 * Display-only estimates from complete, ordered enemy types at the scout screen.
 * The signatures use SeaBattle.KINDS and exclude combinations shared by nodes.
 * Adapted from the fleet tables of 舰R百科 contributors (CC BY-NC-SA 4.0).
 * See docs/SOURCES.md. No decision about combat or clearance reads this class.
 */
final class RouteTrace {
    private final String code;
    private final String[] groups;
    private String completed="";
    private char pending='?';

    private static String patterns(String code){
        switch(code){
            case "2-6":
                return "A:CBBAAA,CDBBAH B:GGBAAH,DDBAHH D:GGEBAA,GDBBAH,CEBAAH E:EEEBAH,CCEDBA,EEDBBB F:DDDBAA,EEDBAH "+
                       "G:CEDDBA,CEBBAA,CEGGGA I:EEDDBA,FFDDAA,FGEDAH J:EECDAA,EFCDBA,FEGCAH K:FECBAH,FEDCBH,EEFAHH L:EEFFCA,EEFGDA,EFFFAA M:FFCEAH,EECAAH,EFCCAA";
            case "7-4":
                return "A:DEBBAA,EDDBAH,ABDBAA B:EDBABA,EDDCHH,EDBBBA C:ECDDBB,ECDBHH,ECDDAH D:EEEBAA,EEDBAH,EDBAAH E:EDDBHH,EDDBAA,EPABAB "+
                       "F:EEDDHH,FDEBBA I:FEDDDD,FDDBAP,EEDBHP J:EEFDDH,FFFDDP,EEPDDH K:EDBBBP,EEAAHP,EDDBHP L:EFEBHH,EEEDDD,FFDDBB M:FEEDPP,EEFDHP,FFFDDB";
            case "7-5":
                return "A:DBBBAA,DBBBAH,DDBHHH B:DBBAAA,GBBAAA C:DEBBAA,EDDBAA,ABDBAA D:CCDBAA,EGGBBA,EGABBB E:ECABHB,GBAABB "+
                       "F:FGBAAH,FDBBAH G:FGEDAH,EECDGA,FEGBAA H:FFEBBA,FFEDAH J:EEEEFE K:FFEBFH L:FFFADD M:GGEBFH O:EEEEHH";
            default:return "";
        }
    }
    RouteTrace(String code){
        this.code=code;
        String groupsForMap=patterns(code);
        groups=groupsForMap.isEmpty()?new String[0]:groupsForMap.split(" ");
    }
    void scout(String types){
        pending='?';
        if(types==null||!types.matches("[A-P]{6}"))return;
        for(String group:groups)if(group.contains(types)){
            pending=group.charAt(0);
            return;
        }
    }
    void report(int count){
        if(groups.length==0||count<=completed.length()||count>5)return;
        while(completed.length()<count-1)completed+="?";
        completed+=pending;
        pending='?';
    }
    String save(){return groups.length==0?"":code+"/"+completed+"/"+pending;}
    void restore(String value){
        completed="";
        pending='?';
        if(groups.length==0||value==null||!value.startsWith(code+"/"))return;
        String trail=value.substring(code.length()+1);
        if(!trail.matches("[A-O?]{0,5}/[A-O?]"))return;
        completed=trail.substring(0,trail.length()-2);
        pending=trail.charAt(trail.length()-1);
    }
    String note(int battles){
        if(completed.length()!=battles||completed.replace("?","").isEmpty())return "";
        StringBuilder line=new StringBuilder(" · 推测战斗点 ");
        for(int i=0;i<battles;i++){
            if(i>0)line.append("→");
            line.append(completed.charAt(i));
        }
        return line.toString();
    }
}
