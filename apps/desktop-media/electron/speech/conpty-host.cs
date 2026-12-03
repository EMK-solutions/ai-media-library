using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class ConptyHost {
  const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000;
  const int JobObjectExtendedLimitInformation = 9;
  const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
  const int STARTF_USESTDHANDLES = 0x00000100;

  static int Main(string[] args) {
    try {
      return Run(args);
    } catch (Exception ex) {
      Console.Error.WriteLine(ex.Message);
      return 1;
    }
  }

  static int Run(string[] args) {
    if (args.Length < 2) return Fail("conpty host expected a working directory and an executable");
    string cwd = args[0];
    string file = args[1];
    var command = new StringBuilder();
    command.Append(Quote(file));
    for (int i = 2; i < args.Length; i++) {
      command.Append(' ');
      command.Append(Quote(args[i]));
    }

    IntPtr outputRead;
    IntPtr inputWrite;
    IntPtr hpc;
    string pipeError = CreateConsole(out outputRead, out inputWrite, out hpc);
    if (pipeError != null) return Fail(pipeError);

    var si = new STARTUPINFOEX();
    si.StartupInfo.cb = Marshal.SizeOf(typeof(STARTUPINFOEX));
    si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    string attrError = AttachPseudoConsole(ref si, hpc);
    if (attrError != null) return Fail(attrError);

    PROCESS_INFORMATION pi;
    bool created = CreateProcessW(
      file,
      command.ToString(),
      IntPtr.Zero,
      IntPtr.Zero,
      false,
      EXTENDED_STARTUPINFO_PRESENT,
      IntPtr.Zero,
      cwd,
      ref si,
      out pi);
    DeleteProcThreadAttributeList(si.lpAttributeList);
    Marshal.FreeHGlobal(si.lpAttributeList);
    if (!created) return Fail("CreateProcess failed: " + Marshal.GetLastWin32Error());

    BindKillOnClose(pi.hProcess);
    var closed = new ManualResetEvent(false);
    var waiter = new Thread(() => {
      WaitForSingleObject(pi.hProcess, uint.MaxValue);
      ClosePseudoConsole(hpc);
      CloseHandle(inputWrite);
      closed.Set();
    });
    waiter.IsBackground = true;
    waiter.Start();

    var stdout = Console.OpenStandardOutput();
    try {
      using (var stream = new FileStream(new Microsoft.Win32.SafeHandles.SafeFileHandle(outputRead, true), FileAccess.Read, 4096, false)) {
        var buf = new byte[4096];
        int read;
        while ((read = stream.Read(buf, 0, buf.Length)) > 0) {
          stdout.Write(buf, 0, read);
          stdout.Flush();
        }
      }
    } catch (IOException) {
      // The pseudoconsole closes the pipe when the child exits.
    }
    closed.WaitOne();
    uint code;
    GetExitCodeProcess(pi.hProcess, out code);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return (int)code;
  }

  static string CreateConsole(out IntPtr outputRead, out IntPtr inputWrite, out IntPtr hpc) {
    outputRead = IntPtr.Zero;
    inputWrite = IntPtr.Zero;
    hpc = IntPtr.Zero;
    IntPtr ptyInRead, ptyOutWrite;
    if (!CreatePipe(out ptyInRead, out inputWrite, IntPtr.Zero, 0) || !CreatePipe(out outputRead, out ptyOutWrite, IntPtr.Zero, 0)) {
      return "CreatePipe failed: " + Marshal.GetLastWin32Error();
    }
    int hr = CreatePseudoConsole(new COORD { X = 120, Y = 30 }, ptyInRead, ptyOutWrite, 0, out hpc);
    CloseHandle(ptyInRead);
    CloseHandle(ptyOutWrite);
    return hr < 0 ? "CreatePseudoConsole failed: " + hr : null;
  }

  static string AttachPseudoConsole(ref STARTUPINFOEX si, IntPtr hpc) {
    IntPtr bytes = IntPtr.Zero;
    InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref bytes);
    si.lpAttributeList = Marshal.AllocHGlobal(bytes);
    if (!InitializeProcThreadAttributeList(si.lpAttributeList, 1, 0, ref bytes)) {
      return "InitializeProcThreadAttributeList failed: " + Marshal.GetLastWin32Error();
    }
    if (!UpdateProcThreadAttribute(si.lpAttributeList, 0, (IntPtr)0x00020016, hpc, (IntPtr)IntPtr.Size, IntPtr.Zero, IntPtr.Zero)) {
      return "UpdateProcThreadAttribute failed: " + Marshal.GetLastWin32Error();
    }
    return null;
  }

  static void BindKillOnClose(IntPtr process) {
    IntPtr job = CreateJobObject(IntPtr.Zero, null);
    if (job == IntPtr.Zero) return;
    var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
    info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    int length = Marshal.SizeOf(info);
    IntPtr ptr = Marshal.AllocHGlobal(length);
    Marshal.StructureToPtr(info, ptr, false);
    SetInformationJobObject(job, JobObjectExtendedLimitInformation, ptr, (uint)length);
    Marshal.FreeHGlobal(ptr);
    AssignProcessToJobObject(job, process);
  }

  static int Fail(string message) {
    Console.Error.WriteLine(message);
    return 1;
  }

  static string Quote(string value) {
    if (value.IndexOfAny(new[] { ' ', '\t', '"' }) < 0) return value;
    var builder = new StringBuilder();
    builder.Append('"');
    int slashes = 0;
    foreach (char ch in value) {
      if (ch == '\\') { slashes++; continue; }
      if (ch == '"') { builder.Append('\\', slashes * 2 + 1); builder.Append('"'); slashes = 0; continue; }
      if (slashes > 0) { builder.Append('\\', slashes); slashes = 0; }
      builder.Append(ch);
    }
    if (slashes > 0) builder.Append('\\', slashes * 2);
    builder.Append('"');
    return builder.ToString();
  }

  [StructLayout(LayoutKind.Sequential)]
  struct COORD { public short X; public short Y; }

  [StructLayout(LayoutKind.Sequential)]
  struct STARTUPINFO {
    public int cb;
    public IntPtr lpReserved, lpDesktop, lpTitle;
    public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
    public short wShowWindow, cbReserved2;
    public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct STARTUPINFOEX { public STARTUPINFO StartupInfo; public IntPtr lpAttributeList; }

  [StructLayout(LayoutKind.Sequential)]
  struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }

  [StructLayout(LayoutKind.Sequential)]
  struct JOBOBJECT_BASIC_LIMIT_INFORMATION {
    public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
    public uint LimitFlags;
    public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
    public uint ActiveProcessLimit;
    public UIntPtr Affinity;
    public uint PriorityClass, SchedulingClass;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct IO_COUNTERS {
    public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount;
    public ulong ReadTransferCount, WriteTransferCount, OtherTransferCount;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION {
    public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
    public IO_COUNTERS IoInfo;
    public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
  }

  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CreatePipe(out IntPtr read, out IntPtr write, IntPtr sa, uint size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll", SetLastError = true)] static extern int CreatePseudoConsole(COORD size, IntPtr input, IntPtr output, uint flags, out IntPtr hpc);
  [DllImport("kernel32.dll")] static extern void ClosePseudoConsole(IntPtr hpc);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr bytes);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returned);
  [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CreateProcessW(string app, string command, IntPtr processAttrs, IntPtr threadAttrs, bool inherit, uint flags, IntPtr env, string cwd, ref STARTUPINFOEX startup, out PROCESS_INFORMATION info);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle, uint ms);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr sa, string name);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, IntPtr info, uint length);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
}
