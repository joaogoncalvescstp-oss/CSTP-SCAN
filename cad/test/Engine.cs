// The stand-in for AutoCAD: the plugin's own Engine class runs the real engine, and lines pass between it and a test script on stdin and stdout.
//   dotnet test.dll engine <node> <folder of host.js> <folder for answers>
using System;
using CstpScan;
static class EngineRun
{
    public static int Go(string[] a)
    {
        var say = Console.Out; var e = new Engine(a[2], a[3], l => { lock (say) { say.WriteLine(l); say.Flush(); } }, a[1]);
        if (!e.Here) { say.WriteLine("not here"); return 1; }
        e.Hello(); string s; while ((s = Console.In.ReadLine()) != null) if (s == "hello") e.Hello(); else e.Send(s);
        e.Stop(); return 0;
    }
}
