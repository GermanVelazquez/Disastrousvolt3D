// Asistente de instalación de la extensión "Disastrousvolt Borrador" para Chrome.
// Chrome no permite instalar extensiones de fuera de la Web Store sin intervención
// del usuario, así que el asistente copia los archivos a una carpeta fija y guía,
// paso a paso y con dibujos, los clics que hay que hacer en chrome://extensions.
// Compilar con: pnpm ext:exe (C# 5 / .NET Framework 4.5+, incluido en Windows).
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

static class Programa
{
    public const string Carpeta = "disastrousvolt-borrador";

    [STAThread]
    static int Main(string[] args)
    {
        // Modo silencioso (para tests y soporte): copia la extensión y termina.
        if (args.Length == 2 && args[0] == "--solo-copiar")
        {
            try
            {
                Console.Out.WriteLine(CopiarExtension(args[1]));
                return 0;
            }
            catch (Exception e)
            {
                Console.Error.WriteLine(e.Message);
                return 1;
            }
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Asistente());
        return 0;
    }

    public static string CarpetaBase()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Disastrousvolt");
    }

    /// Copia la extensión embebida en base\disastrousvolt-borrador (reemplaza una versión anterior).
    public static string CopiarExtension(string baseDir)
    {
        string baseFull = Path.GetFullPath(baseDir);
        string destino = Path.Combine(baseFull, Carpeta);
        if (Directory.Exists(destino)) Directory.Delete(destino, true);
        Directory.CreateDirectory(baseFull);
        string prefijo = destino + Path.DirectorySeparatorChar;
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("extension.zip"))
        using (ZipArchive zip = new ZipArchive(s, ZipArchiveMode.Read))
        {
            foreach (ZipArchiveEntry entrada in zip.Entries)
            {
                if (string.IsNullOrEmpty(entrada.Name)) continue;
                string ruta = Path.GetFullPath(Path.Combine(baseFull, entrada.FullName));
                if (!ruta.StartsWith(prefijo, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Ruta inválida en el paquete: " + entrada.FullName);
                Directory.CreateDirectory(Path.GetDirectoryName(ruta));
                entrada.ExtractToFile(ruta, true);
            }
        }
        if (!File.Exists(Path.Combine(destino, "manifest.json")))
            throw new InvalidDataException("El paquete no trae manifest.json.");
        return destino;
    }

    public static string BuscarChrome()
    {
        RegistryKey[] raices = { Registry.CurrentUser, Registry.LocalMachine };
        foreach (RegistryKey r in raices)
        {
            using (RegistryKey k = r.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe"))
            {
                if (k == null) continue;
                string v = k.GetValue("") as string;
                if (!string.IsNullOrEmpty(v) && File.Exists(v.Trim('"'))) return v.Trim('"');
            }
        }
        string[] candidatos = {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        };
        foreach (string c in candidatos)
        {
            if (string.IsNullOrEmpty(c)) continue;
            string ruta = Path.Combine(c, @"Google\Chrome\Application\chrome.exe");
            if (File.Exists(ruta)) return ruta;
        }
        return null;
    }
}

class Asistente : Form
{
    const int Total = 7;
    static readonly Color Azul = Color.FromArgb(26, 115, 232);
    static readonly Color Rojo = Color.FromArgb(220, 38, 38);
    static readonly Color Oscuro = Color.FromArgb(24, 24, 27);

    readonly Label lblPaso = new Label();
    readonly Label lblTitulo = new Label();
    readonly Panel contenido = new Panel();
    readonly Button btnAtras = new Button();
    readonly Button btnSiguiente = new Button();
    readonly CheckBox chkAdelante = new CheckBox();

    int paso;
    string chrome;
    string carpetaExtension;

    public Asistente()
    {
        Text = "Instalar Disastrousvolt Borrador " + VersionExtension.Valor;
        Font = new Font("Segoe UI", 10.5f);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        ClientSize = new Size(620, 500);
        BackColor = Color.White;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

        Panel cabecera = new Panel { Dock = DockStyle.Top, Height = 78, BackColor = Oscuro };
        lblPaso.SetBounds(24, 12, 560, 22);
        lblPaso.ForeColor = Color.FromArgb(161, 161, 170);
        lblTitulo.SetBounds(24, 34, 580, 34);
        lblTitulo.ForeColor = Color.White;
        lblTitulo.Font = new Font("Segoe UI Semibold", 15f);
        cabecera.Controls.Add(lblPaso);
        cabecera.Controls.Add(lblTitulo);

        Panel pie = new Panel { Dock = DockStyle.Bottom, Height = 60, BackColor = Color.FromArgb(244, 244, 245) };
        chkAdelante.Text = "Mantener esta ventana adelante";
        chkAdelante.SetBounds(20, 18, 260, 26);
        chkAdelante.Checked = true;
        chkAdelante.CheckedChanged += delegate { TopMost = chkAdelante.Checked; };
        btnAtras.Text = "◀  Atrás";
        btnAtras.SetBounds(330, 12, 120, 36);
        btnAtras.Click += delegate { Mostrar(paso - 1); };
        btnSiguiente.SetBounds(460, 12, 140, 36);
        btnSiguiente.Click += delegate { if (paso == Total - 1) Close(); else Mostrar(paso + 1); };
        pie.Controls.Add(chkAdelante);
        pie.Controls.Add(btnAtras);
        pie.Controls.Add(btnSiguiente);

        contenido.Dock = DockStyle.Fill;
        contenido.Padding = new Padding(24, 16, 24, 8);
        Controls.Add(contenido);
        Controls.Add(cabecera);
        Controls.Add(pie);

        // Abajo a la derecha: deja ver la parte de arriba de Chrome mientras se siguen los pasos.
        StartPosition = FormStartPosition.Manual;
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        Location = new Point(Math.Max(area.Left, area.Right - Width - 16), Math.Max(area.Top, area.Bottom - Height - 16));
        TopMost = true;

        chrome = Programa.BuscarChrome();
        Mostrar(0);
    }

    // ---------- Pasos ----------

    void Mostrar(int p)
    {
        paso = Math.Max(0, Math.Min(Total - 1, p));
        contenido.Controls.Clear();
        lblPaso.Text = paso == 0 ? "Bienvenida" : "Paso " + paso + " de " + (Total - 1);
        btnAtras.Visible = paso > 0;
        btnSiguiente.Text = paso == Total - 1 ? "Terminar" : "Siguiente  ▶";
        btnSiguiente.Enabled = true;
        int y = 16;

        switch (paso)
        {
            case 0:
                lblTitulo.Text = "¡Hola! Vamos a instalar la extensión";
                y = Texto(y, "Este asistente instala la extensión Disastrousvolt Borrador en Google Chrome. " +
                    "Son unos pasos cortos y te vamos a mostrar exactamente dónde hacer clic.\n\n" +
                    "Consejo: dejá esta ventana abierta al costado mientras usás Chrome. " +
                    "Cuando termines cada paso, volvé acá y tocá \"Siguiente\".");
                if (chrome == null)
                {
                    y = Texto(y + 8, "⚠  No encontramos Google Chrome en esta computadora. " +
                        "Instalalo desde google.com/chrome y después volvé a abrir este instalador.", Rojo);
                    btnSiguiente.Enabled = false;
                }
                break;

            case 1:
                lblTitulo.Text = "Copiar los archivos";
                y = Texto(y, "Primero copiamos la extensión a una carpeta de tu computadora. " +
                    "No la borres ni la muevas: Chrome la usa todo el tiempo.");
                Label estado = null;
                y = Boton(y + 8, "Copiar archivos", delegate
                {
                    try
                    {
                        Cursor = Cursors.WaitCursor;
                        carpetaExtension = Programa.CopiarExtension(Programa.CarpetaBase());
                        estado.ForeColor = Color.FromArgb(22, 163, 74);
                        estado.Text = "✓ Listo. Los archivos quedaron en:\n" + carpetaExtension + "\n\nTocá \"Siguiente\".";
                        btnSiguiente.Enabled = true;
                    }
                    catch (Exception e)
                    {
                        // La copia borra la versión anterior primero: no dejar avanzar con una carpeta incompleta.
                        carpetaExtension = null;
                        btnSiguiente.Enabled = false;
                        estado.ForeColor = Rojo;
                        estado.Text = "No se pudieron copiar los archivos (" + e.Message + ").\n" +
                            "Cerrá Google Chrome y volvé a tocar \"Copiar archivos\".";
                    }
                    finally { Cursor = Cursors.Default; }
                });
                estado = AgregarLabel(y + 8, 110, "");
                btnSiguiente.Enabled = carpetaExtension != null;
                if (carpetaExtension != null) estado.Text = "✓ Ya están copiados en:\n" + carpetaExtension;
                break;

            case 2:
                lblTitulo.Text = "Abrir Chrome en \"Extensiones\"";
                y = Texto(y, "Tocá el botón de abajo. Se va a abrir Google Chrome en la página de extensiones.");
                y = Boton(y + 8, "Abrir Chrome", delegate { AbrirChrome(); });
                y = Texto(y + 12, "Si no se abre, en Chrome escribí chrome://extensions en la barra de direcciones " +
                    "(arriba de todo) y apretá Enter.");
                Dibujo(y + 4, 90, DibujarBarraDirecciones);
                break;

            case 3:
                lblTitulo.Text = "Activar el \"Modo de desarrollador\"";
                y = Texto(y, "En la página de extensiones, arriba a la DERECHA, hay un interruptor que dice " +
                    "\"Modo de desarrollador\". Hacé clic para encenderlo (se pone azul).");
                Dibujo(y + 8, 150, DibujarModoDesarrollador);
                break;

            case 4:
                lblTitulo.Text = "Tocar \"Cargar extensión sin empaquetar\"";
                y = Texto(y, "Al activar el modo de desarrollador aparecen botones nuevos arriba a la IZQUIERDA. " +
                    "Hacé clic en el primero: \"Cargar extensión sin empaquetar\" " +
                    "(en algunas computadoras dice \"Cargar descomprimida\").");
                Dibujo(y + 8, 130, DibujarBotonCargar);
                break;

            case 5:
                lblTitulo.Text = "Elegir la carpeta";
                Portapapeles(carpetaExtension);
                y = Texto(y, "Se abrió una ventana para elegir una carpeta. Ya copiamos la ubicación por vos:\n" +
                    "1) hacé clic en la barra de arriba de esa ventana,\n" +
                    "2) apretá Ctrl + V para pegar y después Enter,\n" +
                    "3) tocá \"Seleccionar carpeta\".");
                TextBox ruta = new TextBox { ReadOnly = true, Text = carpetaExtension ?? "" };
                ruta.SetBounds(24, y + 6, 420, 28);
                contenido.Controls.Add(ruta);
                Button copiar = new Button { Text = "Copiar de nuevo" };
                copiar.SetBounds(452, y + 4, 144, 32);
                copiar.Click += delegate { Portapapeles(carpetaExtension); };
                contenido.Controls.Add(copiar);
                Dibujo(y + 44, 130, DibujarSelectorCarpeta);
                break;

            case 6:
                lblTitulo.Text = "Fijar el ícono e iniciar sesión";
                y = Texto(y, "¡Ya está instalada! Último detalle:\n" +
                    "1) Arriba a la derecha de Chrome tocá la pieza de rompecabezas.\n" +
                    "2) Buscá \"Disastrousvolt Borrador\" y tocá el alfiler para que quede a la vista.\n" +
                    "3) Tocá el ícono nuevo e iniciá sesión con el usuario y la contraseña del panel.");
                y = Dibujo(y + 6, 120, DibujarFijar);
                Texto(y + 6, "Si algún día hay una versión nueva, volvé a abrir este instalador, " +
                    "tocá \"Copiar archivos\" y después ⟳ en chrome://extensions.", Color.FromArgb(82, 82, 91));
                break;
        }
    }

    // ---------- Acciones ----------

    void AbrirChrome()
    {
        if (chrome == null) return;
        try { Process.Start(chrome, "chrome://extensions"); }
        catch (Exception e)
        {
            MessageBox.Show(this, "No pudimos abrir Chrome (" + e.Message + "). Abrilo a mano y escribí chrome://extensions.",
                Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    void Portapapeles(string texto)
    {
        if (string.IsNullOrEmpty(texto)) return;
        try { Clipboard.SetText(texto); } catch { }
    }

    // ---------- Construcción de la pantalla ----------

    Label AgregarLabel(int y, int alto, string texto)
    {
        Label l = new Label { Text = texto, AutoSize = false };
        l.SetBounds(24, y, 572, alto);
        contenido.Controls.Add(l);
        return l;
    }

    int Texto(int y, string texto) { return Texto(y, texto, Color.FromArgb(39, 39, 42)); }

    int Texto(int y, string texto, Color color)
    {
        Size medida = TextRenderer.MeasureText(texto, Font, new Size(572, 0), TextFormatFlags.WordBreak);
        Label l = AgregarLabel(y, medida.Height + 4, texto);
        l.ForeColor = color;
        return y + l.Height;
    }

    int Boton(int y, string texto, EventHandler accion)
    {
        Button b = new Button { Text = texto, BackColor = Azul, ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
        b.FlatAppearance.BorderSize = 0;
        b.Font = new Font("Segoe UI Semibold", 11f);
        b.SetBounds(24, y, 220, 42);
        b.Click += accion;
        contenido.Controls.Add(b);
        return y + b.Height;
    }

    int Dibujo(int y, int alto, Action<Graphics, Rectangle> pintar)
    {
        Lienzo c = new Lienzo();
        c.SetBounds(24, y, 572, alto);
        c.Paint += delegate(object s, PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
            pintar(e.Graphics, new Rectangle(0, 0, c.Width - 1, c.Height - 1));
        };
        contenido.Controls.Add(c);
        return y + alto;
    }

    class Lienzo : Panel
    {
        public Lienzo() { DoubleBuffered = true; }
    }

    // ---------- Dibujos (maquetas simplificadas de Chrome) ----------

    static GraphicsPath Redondeado(RectangleF r, float radio)
    {
        GraphicsPath g = new GraphicsPath();
        float d = Math.Min(radio * 2, Math.Min(r.Width, r.Height));
        g.AddArc(r.X, r.Y, d, d, 180, 90);
        g.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        g.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        g.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        g.CloseFigure();
        return g;
    }

    static void Ventana(Graphics g, Rectangle r)
    {
        using (GraphicsPath p = Redondeado(r, 8))
        using (SolidBrush fondo = new SolidBrush(Color.FromArgb(248, 250, 253)))
        using (Pen borde = new Pen(Color.FromArgb(212, 212, 216)))
        {
            g.FillPath(fondo, p);
            g.DrawPath(borde, p);
        }
    }

    static void Resaltar(Graphics g, RectangleF r)
    {
        using (Pen p = new Pen(Rojo, 3))
            g.DrawEllipse(p, r.X - 10, r.Y - 8, r.Width + 20, r.Height + 16);
    }

    static void TextoEn(Graphics g, string texto, float tam, Color color, float x, float y, bool negrita)
    {
        using (Font f = new Font("Segoe UI", tam, negrita ? FontStyle.Bold : FontStyle.Regular))
        using (SolidBrush b = new SolidBrush(color))
            g.DrawString(texto, f, b, x, y);
    }

    static void DibujarBarraDirecciones(Graphics g, Rectangle r)
    {
        Ventana(g, r);
        RectangleF barra = new RectangleF(20, 24, r.Width - 40, 36);
        using (GraphicsPath p = Redondeado(barra, 18))
        using (SolidBrush b = new SolidBrush(Color.FromArgb(232, 234, 237)))
            g.FillPath(b, p);
        TextoEn(g, "chrome://extensions", 12, Color.Black, 40, 31, false);
        Resaltar(g, new RectangleF(30, 26, 190, 32));
    }

    static void DibujarModoDesarrollador(Graphics g, Rectangle r)
    {
        Ventana(g, r);
        using (SolidBrush cab = new SolidBrush(Color.White))
            g.FillRectangle(cab, 1, 1, r.Width - 1, 56);
        TextoEn(g, "≡  Extensiones", 13, Color.FromArgb(32, 33, 36), 16, 16, false);
        TextoEn(g, "Modo de desarrollador", 10.5f, Color.FromArgb(32, 33, 36), r.Width - 250, 19, false);
        RectangleF tecla = new RectangleF(r.Width - 66, 20, 40, 20);
        using (GraphicsPath p = Redondeado(tecla, 10))
        using (SolidBrush b = new SolidBrush(Color.FromArgb(138, 180, 248)))
            g.FillPath(b, p);
        using (SolidBrush b = new SolidBrush(Azul))
            g.FillEllipse(b, tecla.Right - 22, tecla.Y - 2, 24, 24);
        Resaltar(g, tecla);
        TextoEn(g, "Hacé clic acá ↑  (se pone azul)", 10.5f, Rojo, r.Width - 290, 74, true);
        TextoEn(g, "Arriba a la derecha de la página", 9.5f, Color.FromArgb(113, 113, 122), 16, r.Height - 30, false);
    }

    static void DibujarBotonCargar(Graphics g, Rectangle r)
    {
        Ventana(g, r);
        string[] botones = { "Cargar extensión sin empaquetar", "Empaquetar extensión", "Actualizar" };
        float x = 16;
        using (Font f = new Font("Segoe UI", 10f))
        {
            for (int i = 0; i < botones.Length; i++)
            {
                SizeF t = g.MeasureString(botones[i], f);
                RectangleF b = new RectangleF(x, 24, t.Width + 24, 34);
                using (GraphicsPath p = Redondeado(b, 6))
                using (Pen borde = new Pen(Color.FromArgb(218, 220, 224)))
                using (SolidBrush fondo = new SolidBrush(Color.White))
                using (SolidBrush tinta = new SolidBrush(Azul))
                {
                    g.FillPath(fondo, p);
                    g.DrawPath(borde, p);
                    g.DrawString(botones[i], f, tinta, b.X + 12, b.Y + 7);
                }
                if (i == 0) Resaltar(g, b);
                x += b.Width + 14;
            }
        }
        TextoEn(g, "↑ Este, el primero de la izquierda", 10.5f, Rojo, 16, 80, true);
    }

    static void DibujarSelectorCarpeta(Graphics g, Rectangle r)
    {
        Ventana(g, r);
        TextoEn(g, "Seleccionar el directorio de la extensión", 10f, Color.FromArgb(32, 33, 36), 14, 8, false);
        RectangleF barra = new RectangleF(14, 34, r.Width - 28, 28);
        using (SolidBrush b = new SolidBrush(Color.White))
        using (Pen borde = new Pen(Azul, 2))
        {
            g.FillRectangle(b, barra);
            g.DrawRectangle(borde, barra.X, barra.Y, barra.Width, barra.Height);
        }
        TextoEn(g, "1) Clic acá  →  2) Ctrl + V  →  Enter", 10.5f, Rojo, 22, 38, true);
        RectangleF boton = new RectangleF(r.Width - 190, r.Height - 44, 170, 32);
        using (SolidBrush b = new SolidBrush(Azul))
            g.FillRectangle(b, boton);
        TextoEn(g, "Seleccionar carpeta", 10.5f, Color.White, boton.X + 18, boton.Y + 6, false);
        Resaltar(g, boton);
        TextoEn(g, "3) Y después acá →", 10.5f, Rojo, r.Width - 380, r.Height - 40, true);
    }

    // Pieza de rompecabezas (ícono de extensiones de Chrome), caja de 22x22.
    static void Rompecabezas(Graphics g, float x, float y)
    {
        using (SolidBrush b = new SolidBrush(Color.FromArgb(95, 99, 104)))
        {
            g.FillRectangle(b, x + 2, y + 6, 14, 14);
            g.FillEllipse(b, x + 6, y + 1, 7, 7);
            g.FillEllipse(b, x + 13, y + 10, 7, 7);
        }
    }

    // Alfiler, caja de 22x22.
    static void Alfiler(Graphics g, float x, float y)
    {
        Color gris = Color.FromArgb(95, 99, 104);
        using (SolidBrush b = new SolidBrush(gris))
        using (Pen p = new Pen(gris, 2))
        {
            g.FillEllipse(b, x + 6, y + 1, 10, 10);
            g.FillRectangle(b, x + 4, y + 9, 14, 3);
            g.DrawLine(p, x + 11, y + 12, x + 11, y + 21);
        }
    }

    static void DibujarFijar(Graphics g, Rectangle r)
    {
        Ventana(g, r);
        Rompecabezas(g, r.Width - 54, 12);
        Resaltar(g, new RectangleF(r.Width - 56, 10, 28, 26));
        RectangleF menu = new RectangleF(r.Width - 330, 50, 300, 54);
        using (GraphicsPath p = Redondeado(menu, 8))
        using (SolidBrush b = new SolidBrush(Color.White))
        using (Pen borde = new Pen(Color.FromArgb(218, 220, 224)))
        {
            g.FillPath(b, p);
            g.DrawPath(borde, p);
        }
        TextoEn(g, "Disastrousvolt Borrador", 10.5f, Color.FromArgb(32, 33, 36), menu.X + 14, menu.Y + 15, false);
        Alfiler(g, menu.Right - 42, menu.Y + 16);
        Resaltar(g, new RectangleF(menu.Right - 42, menu.Y + 16, 22, 22));
        TextoEn(g, "1) La pieza de\nrompecabezas", 10f, Rojo, 16, 14, true);
        TextoEn(g, "2) El alfiler", 10f, Rojo, 16, 70, true);
    }
}
