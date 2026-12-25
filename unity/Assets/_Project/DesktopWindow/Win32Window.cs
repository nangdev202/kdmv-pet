// All Win32 interop, with no UnityEngine dependency so it can be tested outside Unity.
// Uses no native callbacks, so it behaves the same under Mono and IL2CPP.
#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN || !UNITY_5_3_OR_NEWER
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

namespace KdmvPets.Desktop
{
    public sealed class Win32Window
    {
        private const int GWL_STYLE = -16, GWL_EXSTYLE = -20;
        private const long WS_POPUP = 0x80000000L, WS_VISIBLE = 0x10000000L;
        private const long WS_EX_TRANSPARENT = 0x20L, WS_EX_LAYERED = 0x80000L;
        private const uint SWP_NOSIZE = 0x1, SWP_NOMOVE = 0x2, SWP_NOACTIVATE = 0x10,
            SWP_FRAMECHANGED = 0x20, SWP_SHOWWINDOW = 0x40;
        private const uint LWA_ALPHA = 0x2;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1), HWND_NOTOPMOST = new IntPtr(-2);

        [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
        [StructLayout(LayoutKind.Sequential)] public struct Point { public int X, Y; }
        [StructLayout(LayoutKind.Sequential)] private struct Margins { public int Left, Right, Top, Bottom; }

        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW", SetLastError = true)]
        private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int index);
        [DllImport("user32.dll", EntryPoint = "GetWindowLongW", SetLastError = true)]
        private static extern int GetWindowLong32(IntPtr hWnd, int index);
        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)]
        private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int index, IntPtr value);
        [DllImport("user32.dll", EntryPoint = "SetWindowLongW", SetLastError = true)]
        private static extern int SetWindowLong32(IntPtr hWnd, int index, int value);
        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetLayeredWindowAttributes(IntPtr hWnd, uint key, byte alpha, uint flags);
        [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out Rect rect);
        [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr hWnd, out Rect rect);
        [DllImport("user32.dll")] private static extern bool ScreenToClient(IntPtr hWnd, ref Point point);
        [DllImport("user32.dll")] private static extern bool GetCursorPos(out Point point);
        [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int virtualKey);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string title);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("dwmapi.dll")] private static extern int DwmExtendFrameIntoClientArea(IntPtr hWnd, ref Margins margins);

        public IntPtr Handle { get; private set; }
        public bool IsOverlay { get; private set; }
        public bool IsClickThrough { get; private set; }

        private long originalStyle, originalExStyle;
        private Rect originalRect;

        public Win32Window(IntPtr handle) { Handle = handle; }

        /// <summary>This process's visible top-level window of the given class ("UnityWndClass" for a Unity player).</summary>
        public static Win32Window FindOwn(string className)
        {
            uint own = (uint)Process.GetCurrentProcess().Id;
            var name = new StringBuilder(256);
            // Not GetActiveWindow(): that returns nothing when another app has focus.
            for (IntPtr h = FindWindowEx(IntPtr.Zero, IntPtr.Zero, null, null); h != IntPtr.Zero;
                 h = FindWindowEx(IntPtr.Zero, h, null, null))
            {
                uint pid;
                GetWindowThreadProcessId(h, out pid);
                if (pid != own || !IsWindowVisible(h)) continue;
                GetClassName(h, name, name.Capacity);
                if (className == null || name.ToString() == className) return new Win32Window(h);
            }
            return null;
        }

        private long Get(int index)
        {
            return IntPtr.Size == 8 ? GetWindowLongPtr64(Handle, index).ToInt64() : GetWindowLong32(Handle, index);
        }

        private void Set(int index, long value)
        {
            if (IntPtr.Size == 8) SetWindowLongPtr64(Handle, index, new IntPtr(value));
            else SetWindowLong32(Handle, index, unchecked((int)value));
        }

        /// <summary>Borderless, per-pixel transparent and topmost. Remembers the previous window for Restore().</summary>
        public bool MakeOverlay()
        {
            if (IsOverlay) return true;
            originalStyle = Get(GWL_STYLE);
            originalExStyle = Get(GWL_EXSTYLE);
            if (!GetWindowRect(Handle, out originalRect)) return false;

            Set(GWL_STYLE, WS_POPUP | WS_VISIBLE);
            // LAYERED stays on for the whole overlay; only TRANSPARENT is toggled, which avoids flicker.
            Set(GWL_EXSTYLE, originalExStyle | WS_EX_LAYERED);
            // A newly layered window is not drawn until its attributes are set.
            SetLayeredWindowAttributes(Handle, 0, 255, LWA_ALPHA);
            // Negative margins extend the glass frame over everything, so DWM blends by our alpha channel.
            var all = new Margins { Left = -1, Right = -1, Top = -1, Bottom = -1 };
            if (DwmExtendFrameIntoClientArea(Handle, ref all) < 0) { IsOverlay = true; Restore(); return false; }
            IsOverlay = true;
            KeepOnTop();
            return true;
        }

        /// <summary>Re-assert topmost without stealing focus. Other topmost windows can cover us.</summary>
        public void KeepOnTop()
        {
            if (!IsOverlay) return;
            SetWindowPos(Handle, HWND_TOPMOST, 0, 0, 0, 0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
        }

        public void SetClickThrough(bool on)
        {
            if (!IsOverlay || on == IsClickThrough) return;
            long style = Get(GWL_EXSTYLE) | WS_EX_LAYERED;
            Set(GWL_EXSTYLE, on ? style | WS_EX_TRANSPARENT : style & ~WS_EX_TRANSPARENT);
            IsClickThrough = on;
        }

        public void Restore()
        {
            if (!IsOverlay) return;
            var none = new Margins();
            DwmExtendFrameIntoClientArea(Handle, ref none);
            Set(GWL_EXSTYLE, originalExStyle);
            Set(GWL_STYLE, originalStyle);
            SetWindowPos(Handle, HWND_NOTOPMOST, originalRect.Left, originalRect.Top,
                originalRect.Right - originalRect.Left, originalRect.Bottom - originalRect.Top,
                SWP_FRAMECHANGED | SWP_SHOWWINDOW);
            IsOverlay = IsClickThrough = false;
        }

        /// <summary>Cursor in client pixels (origin top-left), valid even while clicks pass through us.</summary>
        public bool TryGetCursor(out Point cursor, out int clientWidth, out int clientHeight)
        {
            Rect client;
            clientWidth = clientHeight = 0;
            if (!GetCursorPos(out cursor) || !ScreenToClient(Handle, ref cursor) || !GetClientRect(Handle, out client))
                return false;
            clientWidth = client.Right;
            clientHeight = client.Bottom;
            return clientWidth > 0 && clientHeight > 0;
        }

        /// <summary>Global key state: works while another app has focus, with no window hook.</summary>
        public static bool IsKeyDown(int virtualKey) { return (GetAsyncKeyState(virtualKey) & 0x8000) != 0; }

        public long Style { get { return Get(GWL_STYLE); } }
        public long ExStyle { get { return Get(GWL_EXSTYLE); } }
    }
}
#endif
