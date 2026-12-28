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
                            app.BeginInvoke((Action)app.ShowAgain);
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
    readonly WebView2 view = new WebView2();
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
        view.Dock=DockStyle.Fill;
        Controls.Add(view);
        Shown+=(s,e)=>Init();
        FormClosing+=(s,e)=>{dead=true;StopWorker();};
    }

    internal void ShowAgain() {
        if (WindowState==FormWindowState.Minimized) WindowState=FormWindowState.Normal;
        Show();Activate();BringToFront();
    }
    async void Init() {
        try {
            if (!File.Exists(Path.Combine(Program.Root,"web","index.html"))) throw new FileNotFoundException("缺少 web 目录");
            CoreWebView2Environment.SetLoaderDllFolderPath(Path.Combine(Program.Root,"runtime","desktop"));
            var profile=Path.Combine(Program.Root,Program.Verify?".cache":".local",Program.Verify?"wv-check":"profile");
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            await view.EnsureCoreWebView2Async(env);
            if (dead) return;
            var core=view.CoreWebView2;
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
                if (dead) return;
                if (e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                    e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited ||
                    e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessUnresponsive) {
                    StopWorker();
                    if (Program.Verify) Program.ExitCode=1;
                    Close();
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
            core.WebMessageReceived+=Message;
            core.NavigationCompleted+=(s,e)=>{
                if(!e.IsSuccess){Program.Error("本地页面加载失败",new Exception(e.WebErrorStatus.ToString()));Close();}
            };
            core.Navigate(Home);
            if (Program.Verify) {
                await Task.Delay(22000);
                if (!dead) { Program.Error("自检超时",new Exception("页面未就绪")); Close(); }
            }
        }catch(Exception ex){if(!dead){Program.Error("无法载入本地界面",ex);Close();}}
    }

    void Post(string type,object text) {
        if(!dead)view.CoreWebView2.PostWebMessageAsJson(codec.Serialize(new {type=type,text=text}));
    }

    async void Message(object sender,CoreWebView2WebMessageReceivedEventArgs args) {
        if(dead||args.Source!=Home)return;
        try {
            string raw=args.WebMessageAsJson;
            var data=codec.Deserialize<Dictionary<string,object>>(raw);
            var cmd=data["cmd"] as string;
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
        try {if(!child.HasExited)child.Kill();}catch(InvalidOperationException){}
    }

    async Task RunWorker(string json,bool shelf=false) {
        string python=Path.Combine(Program.Root,"runtime","MRA","python","python.exe");
        var start=new ProcessStartInfo(python,"-I -X utf8 -u desktop.py"){
            WorkingDirectory=Program.Root,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
        };
        start.EnvironmentVariables.Remove("MAAFW_BINARY_PATH");
        using(var process=Process.Start(start)){
            child=process; stopped=false;
            string result="";
            bool workerError=false;
            try {
                var err=process.StandardError.ReadToEndAsync();
                var data=Encoding.UTF8.GetBytes(json+"\n");
                process.StandardInput.BaseStream.Write(data,0,data.Length);
                process.StandardInput.Close();
                while(true){
                    string line=await process.StandardOutput.ReadLineAsync();
                    if(line==null)break;
                    if(dead||stopped||line.Length>(shelf?1400000:65536)||!line.StartsWith("{"))continue;
                    try{
                        var obj=codec.Deserialize<Dictionary<string,object>>(line);
                        var type=obj["type"] as string;
                        if(type=="error")workerError=true;
                        if(type=="preview")result=(string)obj["text"];
                        Post(type,obj["text"]);
                    }catch(ArgumentException){}
                }
                await err;
                await Task.Run(()=>process.WaitForExit());
                if(!dead){
                    if(stopped)Post("stopped","已停止任务，游戏保持当前状态");
                    else if(process.ExitCode!=0&&!workerError)Post("error","组件异常结束，本轮未继续");
                    Post("idle","");
                }
            } finally {
                if (!process.HasExited)StopWorker();
                child=null;
            }
            if (Program.Verify && !dead)await SelfTest(result);
        }
    }
    async Task SelfTest(string result){
        var core=view.CoreWebView2;
        if(core.Settings.AreBrowserAcceleratorKeysEnabled)
            throw new Exception("浏览器刷新快捷键可能断开任务控制");
        string ok=await core.ExecuteScriptAsync("!!(document.querySelector('[data-edit=battle]')&&window.UI.win&&window.Lex.plan(UI.S).items.length>0&&document.body.innerText.includes('开始任务'))");
        if(ok!="true"||!result.Contains("3-4"))throw new Exception("界面或离线任务预览未通过 "+result);
        await Task.Delay(350);
        using(var png=File.Create(Path.Combine(Program.Root,".cache","desktop.png")))
            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
        File.WriteAllText(Path.Combine(Program.Root,".cache","desktop-verify.txt"),"通过 WebView2 + 本地任务预览 · "+result);
        Close();
    }
}
