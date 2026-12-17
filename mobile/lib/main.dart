import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

/// Doorway for Android: a home screen that opens each way of using the venue (walk, AR, VR, arena, intro).
/// The venue itself is the live site, shown inside the app with the camera, microphone and motion
/// sensors it needs, so the app is always the current version.
const String site = 'https://namma-space-three.vercel.app';

/// The one venue the app opens: the auditorium joined to the area outside it (the model with the rebuilt stage).
const String venueId = 'third-floor';
const String venueName = 'Auditorium and outer area';
const String venueAbout = 'The lobby, lifts, stairs and corridors, and through the two rear doors the auditorium with its stage.';
const List<String> venueFacts = ['44 places', '102 seats', '5 exits'];

/// The app's colours ("Ember"): warm coral on charcoal. The pages inside the app are asked for the same skin.
const String skin = 'ember';
const Color ink = Color(0xFF141110);
const Color panel = Color(0xFF201A18);
const Color line = Color(0xFF3A2E2A);
const Color accent = Color(0xFFFF7A59);
const Color onAccent = Color(0xFF3F1408);
const Color paper = Color(0xFFF5ECE8);
const Color muted = Color(0xFFB3A29B);

class Mode {
  const Mode(this.title, this.blurb, this.icon, this.query);
  final String title;
  final String blurb;
  final IconData icon;

  /// Added to the venue's address to open it this way.
  final String query;

  String get address => '$site/experience/?venue=$venueId$query&skin=$skin';
}

/// The four ways into the venue, shown as tiles.
const List<Mode> modes = [
  Mode('Walk', 'Walk the 3D scan and get a route to any place', Icons.directions_walk, ''),
  Mode('AR guide', 'The route over your camera in the real building', Icons.view_in_ar, '&ar=1'),
  Mode('VR walk', 'Turn to look, take real steps, attend the lecture', Icons.vrpano, '&vr'),
  Mode('Arena', 'Meet friends inside with a room code and play', Icons.sports_esports, '&play'),
];

/// The animated introduction, offered as the screen's main button.
const Mode intro = Mode('Play the intro', 'The plan, the building rising, and its figures', Icons.movie_filter, '&intro');

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Color(0x00000000),
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: ink,
    systemNavigationBarIconBrightness: Brightness.light,
  ));
  runApp(const DoorwayApp());
}

class DoorwayApp extends StatelessWidget {
  const DoorwayApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Doorway',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        scaffoldBackgroundColor: ink,
        colorScheme: const ColorScheme.dark(primary: accent, onPrimary: onAccent, surface: panel, onSurface: paper),
      ),
      home: const HomeScreen(),
    );
  }
}

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    void open(Mode mode) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => VenueScreen(title: '${mode.title} · $venueName', address: mode.address)));
    return Scaffold(
      body: SafeArea(
        child: Center(
          // On a tablet the screen keeps a phone's width, in the middle.
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 26, 20, 24),
              children: [
                const Text.rich(
                  TextSpan(children: [TextSpan(text: 'Door'), TextSpan(text: '/', style: TextStyle(color: accent)), TextSpan(text: 'way')]),
                  style: TextStyle(fontSize: 38, fontWeight: FontWeight.w700, color: paper, height: 1, letterSpacing: -0.5),
                ),
                const SizedBox(height: 8),
                const Text('Walk it. Find your way. Meet inside.', style: TextStyle(color: muted, fontSize: 15)),
                const SizedBox(height: 22),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(color: panel, borderRadius: BorderRadius.circular(18), border: Border.all(color: line)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const _Label('VENUE'),
                      const SizedBox(height: 6),
                      const Text(venueName, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: paper, height: 1.2)),
                      const SizedBox(height: 6),
                      const Text(venueAbout, style: TextStyle(color: muted, fontSize: 13, height: 1.4)),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final fact in venueFacts)
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                              decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), border: Border.all(color: line)),
                              child: Text(fact, style: const TextStyle(color: paper, fontSize: 12)),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 22),
                const _Label('WAYS IN'),
                const SizedBox(height: 10),
                GridView(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 12, mainAxisSpacing: 12, mainAxisExtent: 156),
                  children: [for (final mode in modes) _Tile(mode: mode, onTap: () => open(mode))],
                ),
                const SizedBox(height: 14),
                SizedBox(
                  height: 56,
                  child: FilledButton.icon(
                    onPressed: () => open(intro),
                    style: FilledButton.styleFrom(
                      backgroundColor: accent,
                      foregroundColor: onAccent,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      textStyle: Theme.of(context).textTheme.labelLarge?.copyWith(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    icon: Icon(intro.icon),
                    label: Text(intro.title),
                  ),
                ),
                const SizedBox(height: 8),
                Text(intro.blurb, textAlign: TextAlign.center, style: const TextStyle(color: muted, fontSize: 12)),
                const SizedBox(height: 22),
                const Text('Needs an internet connection. The AR guide and voice chat ask for the camera and the microphone when you use them.',
                    style: TextStyle(color: muted, fontSize: 12, height: 1.4)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Text(text, style: const TextStyle(color: muted, fontSize: 11, letterSpacing: 1.6, fontWeight: FontWeight.w500));
}

/// One way into the venue: its icon, its name and a line about it.
class _Tile extends StatelessWidget {
  const _Tile({required this.mode, required this.onTap});
  final Mode mode;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: panel,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(18), border: Border.all(color: line)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(color: accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(12)),
                child: Icon(mode.icon, color: accent, size: 24),
              ),
              const Spacer(),
              Text(mode.title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: paper)),
              const SizedBox(height: 3),
              Text(mode.blurb, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: muted, fontSize: 12, height: 1.3)),
            ],
          ),
        ),
      ),
    );
  }
}

/// One venue, one way of using it: the live page filling the screen.
class VenueScreen extends StatefulWidget {
  const VenueScreen({super.key, required this.title, required this.address});
  final String title;
  final String address;

  @override
  State<VenueScreen> createState() => _VenueScreenState();
}

class _VenueScreenState extends State<VenueScreen> {
  late final WebViewController page;
  int progress = 0;
  String? problem;

  @override
  void initState() {
    super.initState();
    // The whole screen for the venue; a swipe from the edge brings the system bars back.
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    page = WebViewController(onPermissionRequest: _allow)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(ink)
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (p) => mounted ? setState(() => progress = p) : null,
        onPageStarted: (_) => mounted ? setState(() => problem = null) : null,
        onPageFinished: (_) => page.runJavaScript(_sameWindow),
        onWebResourceError: (e) {
          if (e.isForMainFrame ?? false) setState(() => problem = 'Could not open the venue. Check the internet connection and try again.');
        },
        onNavigationRequest: (request) {
          final to = Uri.parse(request.url);
          // The site's "Home" leads to its own front page: here, home is the app's first screen.
          if (to.host == Uri.parse(site).host && !to.path.startsWith('/experience')) {
            Navigator.of(context).maybePop();
            return NavigationDecision.prevent;
          }
          // The app is for this one venue: the site's switch to its other venues, and links elsewhere, go nowhere.
          final other = to.queryParameters['venue'];
          if (to.host != Uri.parse(site).host || (other != null && other != venueId)) return NavigationDecision.prevent;
          return NavigationDecision.navigate;
        },
      ));
    final platform = page.platform;
    // Sound (the lecture, the match, friends' voices) plays without a tap on each one.
    if (platform is AndroidWebViewController) platform.setMediaPlaybackRequiresUserGesture(false);
    page.loadRequest(Uri.parse(widget.address));
  }

  /// Links the site opens in a new tab open in this one (the app has a single window), and links between the
  /// venue's pages keep the app's colours.
  static const String _sameWindow = "document.addEventListener('click', function (e) { var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return; if (a.target === '_blank') a.target = '_self'; try { var u = new URL(a.href); if (u.pathname.indexOf('/experience') === 0 && !u.searchParams.has('skin')) { u.searchParams.set('skin', '$skin'); a.href = u.toString(); } } catch (err) {} }, true);";

  /// The page asks for the camera (AR guide) or the microphone (voice chat): Android is asked first, then the page is answered.
  Future<void> _allow(WebViewPermissionRequest request) async {
    final wanted = <Permission>[
      if (request.types.contains(WebViewPermissionResourceType.camera)) Permission.camera,
      if (request.types.contains(WebViewPermissionResourceType.microphone)) Permission.microphone,
    ];
    if (wanted.isEmpty) return request.grant();
    final answers = await wanted.request();
    answers.values.every((s) => s.isGranted) ? await request.grant() : await request.deny();
  }

  @override
  void dispose() {
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final navigator = Navigator.of(context);
        // Back goes back within the venue first (out of AR to the viewer, say), then to the app's home.
        if (await page.canGoBack()) {
          await page.goBack();
        } else {
          navigator.pop();
        }
      },
      child: Scaffold(
        backgroundColor: ink,
        body: Stack(
          children: [
            Positioned.fill(child: WebViewWidget(controller: page)),
            if (progress < 100 && problem == null)
              Positioned.fill(
                child: ColoredBox(
                  color: ink,
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text.rich(
                          TextSpan(children: [TextSpan(text: 'Door'), TextSpan(text: '/', style: TextStyle(color: accent)), TextSpan(text: 'way')]),
                          style: TextStyle(fontSize: 26, fontWeight: FontWeight.w700, color: paper),
                        ),
                        const SizedBox(height: 18),
                        SizedBox(
                          width: 190,
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(4),
                            child: LinearProgressIndicator(value: progress / 100, minHeight: 4, color: accent, backgroundColor: line),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Text(widget.title, style: const TextStyle(color: muted, fontSize: 13)),
                      ],
                    ),
                  ),
                ),
              ),
            if (problem != null)
              Positioned.fill(
                child: ColoredBox(
                  color: ink,
                  child: Center(
                    child: Padding(
                      padding: const EdgeInsets.all(28),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.wifi_off, color: muted, size: 40),
                          const SizedBox(height: 14),
                          Text(problem!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, height: 1.4, color: paper)),
                          const SizedBox(height: 18),
                          FilledButton(
                            onPressed: () => page.loadRequest(Uri.parse(widget.address)),
                            style: FilledButton.styleFrom(backgroundColor: accent, foregroundColor: onAccent),
                            child: const Text('Try again'),
                          ),
                          TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Back')),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
