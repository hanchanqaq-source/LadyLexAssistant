using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program {
    internal static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    internal static readonly bool Verify = Array.IndexOf(Environment.GetCommandLineArgs(),"--verify") >= 0;
    internal static int ExitCode = 0;

    [STAThread]
    static int Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        string channel = @"Local\LadyLex_User_v1" + (Verify ? "_QA" : "");
        using (var mutex = new Mutex(true, channel, out first))
        using (var wake = new EventWaitHandle(false,EventResetMode.AutoReset,channel+"_wake")) {
            if (!first) { wake.Set();return 0; }
            try {
                using (var app = new LadyWindow()) {
                    var listen = ThreadPool.RegisterWaitForSingleObject(wake,(s,ok) => {
                        if (app.IsHandleCreated && !app.IsDisposed)
                            try { app.BeginInvoke((Action)app.ShowAgain); } catch (InvalidOperationException) { }
                    },null,-1,false);
                    Application.Run(app);
                    listen.Unregister(null);
                }
            } catch (Exception ex) {
                Error("启动失败",ex);
            }
        }
        return ExitCode;
    }

    internal static void Error(string text,Exception ex) {
        ExitCode=1;
        var message=text+"。请检查 Edge WebView2 与太太助手的运行目录。\r\n"+ex.Message;
        if (Verify) File.WriteAllText(Path.Combine(Root,".cache","desktop-verify.txt"),message);
        else MessageBox.Show(message,"太太助手",MessageBoxButtons.OK,MessageBoxIcon.Warning);
    }
}

internal sealed class LadyWindow : Form {
    const string Home = "https://ladylex.local/index.html";
    WebView2 view;
    bool recovering, testedRecovery, pageReady, timeout, loaderConfigured;
    readonly JavaScriptSerializer codec = new JavaScriptSerializer {MaxJsonLength=1600000};
    readonly HashSet<string> allowed = new HashSet<string> {
        "www.jianniang.com","www.moefantasy.com","www.taptap.cn","www.zjsnrwiki.com",
        "www.bilibili.com","github.com","shizuku.rikka.app","creativecommons.org"
    };
    Process child;
    bool dead;
    bool stopped;
    bool checkedApp;

    internal LadyWindow() {
        Text="太太助手  ·  战舰少女R";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        AutoScaleMode=AutoScaleMode.Dpi;
        AutoScaleDimensions=new SizeF(96,96);
        var area=Screen.FromPoint(Cursor.Position).WorkingArea;
        Size=new Size(Math.Min(1280,area.Width-36),Math.Min(928,area.Height-38));
        MinimumSize=new Size(680,520);
        BackColor=Color.FromArgb(241,245,250);
        if(Program.Verify){ShowInTaskbar=false;Opacity=0;Size=new Size(1260,890);}
        Shown+=(s,e)=>Init();
        FormClosing+=(s,e)=>{dead=true;StopWorker();};
    }

    internal void ShowAgain() {
        if (WindowState==FormWindowState.Minimized) WindowState=FormWindowState.Normal;
        Show();Activate();BringToFront();
    }
    static bool TimedOut(long quietMilliseconds) {return quietMilliseconds>=120000;}
    bool Current(WebView2 owner){return !dead&&!recovering&&owner==view&&!owner.IsDisposed;}
    void ShowRecovery(string text, bool simulate=false){
        if(dead||recovering)return;
        recovering=true;
        StopWorker();
        if(Program.Verify&&!simulate){
            Program.Error("界面恢复测试未完成",new Exception(text));Close();return;
        }
        // Detach on the next UI turn. A WebView callback may still be on the stack.
        var previous=view;
        BeginInvoke((Action)(()=>{
            if(dead)return;
            if(previous!=null){
                Controls.Remove(previous);
                try{previous.Dispose();}catch(InvalidOperationException){}
            }
            view=null;
            var box=new TableLayoutPanel {Dock=DockStyle.Fill,ColumnCount=1,RowCount=2,
                Padding=new Padding(32),BackColor=BackColor};
            box.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
            box.RowStyles.Add(new RowStyle(SizeType.Percent,52));
            box.RowStyles.Add(new RowStyle(SizeType.Percent,48));
            var detail=new Label {Text=text+"\r\n已停止本轮。重新打开会保留已保存的资料，不会重新执行任务。",
                AutoSize=true,Anchor=AnchorStyles.Bottom,TextAlign=ContentAlignment.MiddleCenter,
                Padding=new Padding(8,10,8,20),ForeColor=Color.FromArgb(26,53,89),
                Font=new Font(SystemFonts.MessageBoxFont.FontFamily,12)};
            var retry=new Button {Text="重新打开太太助手",AutoSize=true,Anchor=AnchorStyles.Top,Padding=new Padding(13,6,13,6)};
            box.Controls.Add(detail,0,0);box.Controls.Add(retry,0,1);Controls.Add(box);
            retry.Click+=(s,e)=>{
                if(!recovering||dead)return;
                if(child!=null){StopWorker();detail.Text="正在停止上一轮任务，请稍后再试。";return;}
                retry.Enabled=false;Controls.Remove(box);box.Dispose();
                recovering=false;checkedApp=false;
                Init();
            };
            if(simulate&&Program.Verify){
                if(child!=null||!TimedOut(120000)||TimedOut(119999)){
                    Program.Error("恢复条件异常",new Exception("超时或子进程状态"));Close();return;
                }
                testedRecovery=true;
                retry.PerformClick();
            }
        }));
    }
    async void WatchBoot(WebView2 owner){
        await Task.Delay(25000);
        if(Current(owner)&&!pageReady)ShowRecovery("本地界面加载超时，请核对 WebView2 和运行目录。");
    }
    async void Init() {
        WebView2 owner=null;
        try {
            owner=view=new WebView2 {Dock=DockStyle.Fill};
            Controls.Add(owner);
            pageReady=false;
            WatchBoot(owner);
            if (!File.Exists(Path.Combine(Program.Root,"web","index.html"))) throw new FileNotFoundException("缺少 web 目录");
            if(!loaderConfigured){
                CoreWebView2Environment.SetLoaderDllFolderPath(Path.Combine(Program.Root,"runtime","desktop"));
                loaderConfigured=true;
            }
            var profile=Path.Combine(Program.Root,Program.Verify?".cache":".local",Program.Verify?"wv-check":"profile");
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            if(!Current(owner))return;
            await owner.EnsureCoreWebView2Async(env);
            if(!Current(owner))return;
            var core=owner.CoreWebView2;
            var settings=core.Settings;
            settings.AreBrowserAcceleratorKeysEnabled=false;
            settings.AreDefaultContextMenusEnabled=false;
            settings.AreDevToolsEnabled=false;
            settings.AreHostObjectsAllowed=false;
            settings.IsStatusBarEnabled=false;
            settings.IsPasswordAutosaveEnabled=false;
            settings.IsGeneralAutofillEnabled=false;
            settings.IsWebMessageEnabled=true;
            // The local page owns the stop button. Do not keep issuing inputs
            // if the browser process or the visible renderer becomes unavailable.
            core.ProcessFailed+=(s,e)=>{
                if(!Current(owner))return;
                if (e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                    e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited ||
                    e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessUnresponsive) {
                    ShowRecovery("网页组件停止响应或意外退出。");
                }
            };
            core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            core.SetVirtualHostNameToFolderMapping("ladylex.local",Path.Combine(Program.Root,"web"),CoreWebView2HostResourceAccessKind.Deny);
            core.NavigationStarting+=(s,e)=>{if(e.Uri!=Home)e.Cancel=true;};
            core.NewWindowRequested+=(s,e)=>{
                e.Handled=true;
                Uri u;
                if(e.IsUserInitiated && Uri.TryCreate(e.Uri,UriKind.Absolute,out u) && u.Scheme=="https" &&
                    allowed.Contains(u.Host) && String.IsNullOrEmpty(u.UserInfo) && u.IsDefaultPort){
                    try { Process.Start(new ProcessStartInfo(u.AbsoluteUri){UseShellExecute=true}); }
                    catch { Post("error","无法打开资料链接，请检查默认浏览器"); }
                }
            };
            core.WebMessageReceived+=(s,e)=>{if(Current(owner))Message(s,e);};
            core.NavigationCompleted+=(s,e)=>{
                if(!Current(owner))return;
                if(!e.IsSuccess)ShowRecovery("本地页面加载失败，请核对运行目录。");
            };
            core.Navigate(Home);
            if (Program.Verify) {
                await Task.Delay(22000);
                if(Current(owner)){Program.Error("自检超时",new Exception("页面未就绪"));Close();}
            }
        }catch(Exception ex){
            if(dead||view!=owner)return;
            if(Program.Verify){Program.Error(testedRecovery?"恢复失败":"启动失败",ex);Close();return;}
            ShowRecovery("无法载入本地界面，请检查 Edge WebView2 与运行目录。");

        }
    }

    void Post(string type,object text) {
        if(dead||recovering||view==null)return;
        try{view.CoreWebView2.PostWebMessageAsJson(codec.Serialize(new {type=type,text=text}));}
        catch(InvalidOperationException){ShowRecovery("界面连接已断开。");}
        catch(System.Runtime.InteropServices.COMException){ShowRecovery("网页组件连接已断开。");}
    }

    async void Message(object sender,CoreWebView2WebMessageReceivedEventArgs args) {
        if(dead||recovering)return;
        try {
            if(args.Source!=Home)return;
            string raw=args.WebMessageAsJson;
            var data=codec.Deserialize<Dictionary<string,object>>(raw);
            var cmd=data["cmd"] as string;
            if(cmd=="status")pageReady=true;
            if(cmd=="quit"){Close();return;}
            if(cmd=="stop"){StopWorker();return;}
            if(cmd=="copy"){Clipboard.SetText((string)data["text"]);return;}
            if(cmd!="status" && cmd!="open" && cmd!="check" && cmd!="scan" && cmd!="tour" && cmd!="supplies" && cmd!="shelf" && cmd!="exit" && cmd!="run" && cmd!="preview")return;
            if(child!=null || raw.Length>8192)return;
            if(Program.Verify) {
                if(cmd!="status" || checkedApp)return;
                checkedApp=true;
                raw="{\"cmd\":\"preview\",\"plan\":{\"items\":[{\"kind\":\"map\",\"code\":\"3-4\"}],\"exitGame\":false}}";
            }
            await RunWorker(raw,cmd=="shelf");
        } catch(Exception ex) {
            if (!dead) {
                if (Program.Verify) {Program.Error("本地任务测试失败",ex);Close();}
                else {Post("error","组件启动失败，请检查运行目录或剪贴板。");Post("idle","");}
            }
        }
    }

    void StopWorker(){
        if(child==null)return;
        stopped=true;
        try {if(!child.HasExited)child.Kill();}
        catch(InvalidOperationException){}
        catch(System.ComponentModel.Win32Exception){if(!dead&&!recovering)Post("error","子任务未能退出，请核对游戏前台。");}
    }

    async Task RunWorker(string json,bool shelf=false) {
        string python=Path.Combine(Program.Root,"runtime","MRA","python","python.exe");
        var start=new ProcessStartInfo(python,"-I -X utf8 -u desktop.py"){
            WorkingDirectory=Program.Root,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
        };
        start.EnvironmentVariables.Remove("MAAFW_BINARY_PATH");
        using(var process=Process.Start(start))
        using(var guard=new System.Windows.Forms.Timer { Interval=1000 }){
            child=process; stopped=false; timeout=false;
            var progress=Stopwatch.StartNew();
            guard.Tick+=(s,e)=>{
                if(child!=process||!TimedOut(progress.ElapsedMilliseconds))return;
                timeout=true;StopWorker();guard.Stop();
            };
            guard.Start();
            string result="";
            bool workerError=false;
            try {
                var err=process.StandardError.BaseStream.CopyToAsync(Stream.Null);
                var data=Encoding.UTF8.GetBytes(json+"\n");
                await process.StandardInput.BaseStream.WriteAsync(data,0,data.Length);
                process.StandardInput.Close();
                while(true){
                    string line=await process.StandardOutput.ReadLineAsync();
                    if(line==null)break;
                    if(dead||stopped||line.Length>(shelf?1400000:65536)||!line.StartsWith("{"))continue;
                    try{
                        var obj=codec.Deserialize<Dictionary<string,object>>(line);
                        var type=obj["type"] as string;
                        if(String.IsNullOrEmpty(type))continue;
                        progress.Restart();
                        if(type=="heartbeat")continue;
                        if(type=="error")workerError=true;
                        if(type=="preview")result=(string)obj["text"];
                        Post(type,obj["text"]);
                    }catch(ArgumentException){}
                }
                await err;
                await Task.Run(()=>process.WaitForExit());
                if(!dead){
                    if(timeout)Post("error","任务组件 2 分钟没有进展，本轮已停止。请检查模拟器和连接。");
                    else if(stopped)Post("stopped","已停止任务，游戏保持当前状态");
                    else if(process.ExitCode!=0&&!workerError)Post("error","组件异常结束，本轮未继续");
                    Post("idle","");
                }
            } finally {
                guard.Stop();
                if (!process.HasExited)StopWorker();
                child=null;
            }
            if (Program.Verify && !dead&&!recovering)await SelfTest(result);
        }
    }
    async Task SelfTest(string result){
        var core=view.CoreWebView2;
        if(core.Settings.AreBrowserAcceleratorKeysEnabled)
            throw new Exception("浏览器刷新快捷键可能断开任务控制");
        // Post("idle") and ExecuteScriptAsync can reach the renderer in either
        // order. Wait for the real task controls, keeping the test bounded.
        string ok=null;
        for(int n=0;n<25;n++){
            if(dead||view==null||recovering||view.CoreWebView2!=core)return;
            ok=await core.ExecuteScriptAsync(@"(function(){
              if(!window.UI || !UI.win)return 'bridge';
              if(!document.querySelector('[data-edit=battle]'))return 'battle';
              try{if(!window.Lex||!Lex.plan(UI.S).items.length)return 'plan';}catch(e){return 'plan';}
              if(UI.V.busy||!document.querySelector('#dock [data-action=review]')||
                 !document.body.innerText.includes('开始任务'))return 'pending';
              return true;
            })()");
            if(ok=="true")break;
            await Task.Delay(100);
        }
        if(ok!="true"||!result.Contains("3-4"))throw new Exception("界面或离线任务预览未通过 "+ok+" "+result);
        await Task.Delay(350);
        using(var png=File.Create(Path.Combine(Program.Root,".cache","desktop.png")))
            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
        if(!testedRecovery){
            ShowRecovery("测试界面恢复",true);
            return;
        }
        File.WriteAllText(Path.Combine(Program.Root,".cache","desktop-verify.txt"),"通过 WebView2、恢复页面、重新打开及本地任务预览 · "+result);
        Close();
    }
}
