import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

/// Doorway for Android: a home screen that opens each way of using the venue (walk, AR, VR, arena, intro).
/// The venue itself is the live site, shown inside the app with the camera, microphone and motion
/// sensors it needs, so the app is always the current version.
const String site = 'https://namma-space-three.vercel.app';

const Color ink = Color(0xFF121614);
const Color panel = Color(0xFF1B211E);
const Color line = Color(0xFF2F3632);
const Color accent = Color(0xFF4FC49C);
const Color muted = Color(0xFF9AA49D);

/// The one venue the app opens: the auditorium joined to the area outside it (the model with the rebuilt stage).
const String venueId = 'third-floor';
const String venueName = 'Auditorium and outer area';
const String venueAbout = 'The lobby, lifts, stairs and corridors, and through the two rear doors the auditorium with its stage and 102 seats.';

class Mode {
  const Mode(this.title, this.blurb, this.icon, this.query);
  final String title;
  final String blurb;
  final IconData icon;

  /// Added to the venue's address to open it this way.
  final String query;

  String get address => '$site/experience/?venue=$venueId$query';
}

const List<Mode> modes = [
  Mode('Walk', 'Walk through the 3D scan and get a route to any place', Icons.directions_walk, ''),
  Mode('AR guide', 'The route drawn over your camera as you walk the real building', Icons.view_in_ar, '&ar=1'),
  Mode('VR walk', 'Turn the phone to look, take real steps to move, and attend the lecture', Icons.vrpano, '&vr'),
  Mode('Arena', 'Meet friends inside the scan with a room code, talk, and play a match', Icons.sports_esports, '&play'),
  Mode('Intro', 'An animated introduction: the plan, the building rising, and its figures', Icons.movie_filter, '&intro'),
];

void main() {
  WidgetsFlutterBinding.ensureInitialized();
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
        colorScheme: const ColorScheme.dark(primary: accent, surface: panel),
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
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 28, 20, 24),
          children: [
            RichText(
              text: const TextSpan(
                style: TextStyle(fontSize: 40, fontWeight: FontWeight.w700, color: Colors.white, height: 1),
                children: [TextSpan(text: 'Door'), TextSpan(text: '/', style: TextStyle(color: accent)), TextSpan(text: 'way')],
              ),
            ),
            const SizedBox(height: 8),
            const Text('Walk it. Find your way. Meet inside.', style: TextStyle(color: muted, fontSize: 15)),
            const SizedBox(height: 24),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: panel, borderRadius: BorderRadius.circular(16), border: Border.all(color: line)),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('VENUE', style: TextStyle(color: muted, fontSize: 11, letterSpacing: 1.6)),
                  SizedBox(height: 6),
                  Text(venueName, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w600)),
                  SizedBox(height: 6),
                  Text(venueAbout, style: TextStyle(color: muted, fontSize: 13, height: 1.35)),
                ],
              ),
            ),
            const SizedBox(height: 18),
            for (final mode in modes)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Material(
                  color: panel,
                  borderRadius: BorderRadius.circular(16),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => open(mode),
                    child: Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: line)),
                      child: Row(
                        children: [
                          Container(
                            width: 46,
                            height: 46,
                            decoration: BoxDecoration(color: accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(12)),
                            child: Icon(mode.icon, color: accent),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(mode.title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
                                const SizedBox(height: 3),
                                Text(mode.blurb, style: const TextStyle(color: muted, fontSize: 13, height: 1.3)),
                              ],
                            ),
                          ),
                          const Icon(Icons.chevron_right, color: muted),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            const SizedBox(height: 6),
            const Text('Needs an internet connection. The AR guide and voice chat ask for the camera and the microphone when you use them.',
                style: TextStyle(color: muted, fontSize: 12, height: 1.4)),
          ],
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

  /// Links the site opens in a new tab open in this one: the app has a single window.
  static const String _sameWindow = "document.addEventListener('click', function (e) { var a = e.target && e.target.closest ? e.target.closest('a[target=_blank]') : null; if (a) a.target = '_self'; }, true);";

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
                        SizedBox(width: 180, child: LinearProgressIndicator(value: progress / 100, color: accent, backgroundColor: line)),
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
                          Text(problem!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, height: 1.4)),
                          const SizedBox(height: 18),
                          FilledButton(onPressed: () => page.loadRequest(Uri.parse(widget.address)), child: const Text('Try again')),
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
