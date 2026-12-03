"""Build domebase: the database page, then the whole deployable site in dist/.

    python build/build_site.py                  # rebuild the database page and dist/
    python build/build_site.py --skip-db        # dist/ only, reusing the page already built
    python build/build_site.py --fresh          # snapshot Supabase first, then build

Layout this script maintains:

    src/                 what the site is: hand-written pages and assets, nothing generated
    work/db/             the fulldome festival database: CSV + SQLite sources, parsers, page build
    work/library/        the library section: the shelf (sources.csv, tags.csv) and its build
    build/build_site.py  this script
    build/nav.py         the site's navigation: one header, injected into every page that asks
    dist/                the deploy root — the only place a server ever serves from

The database page is a generated artifact: markup, script and data all come out of work/db, so
it is written straight into dist/ and never lives in src/. Nothing under work/ is copied into
dist/, so the programme text dumps, the SQLite file and the build scripts stay private.
"""
import argparse, gzip, pathlib, shutil, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent      # domebase/
sys.path.insert(0, str(ROOT / "build"))
import nav                                                 # the site's navigation: build/nav.py
SRC = ROOT / "src"                                         # hand-written site
DB = ROOT / "work" / "db"                                  # the data pipeline
LIB = ROOT / "work" / "library"                            # the library section's pipeline
SHEET = SRC / "assets" / "css" / "site.css"                # the one stylesheet
DIST = ROOT / "dist"                                       # deploy this
BINARY = {".woff", ".woff2", ".png", ".jpg", ".jpeg", ".gif", ".ico", ".sqlite", ".xlsx"}
GENERATED = ("database", "library")   # sections whose page this build writes into dist/;
                                      # their sources stay in src/, and they are not copied in


def sh(cmd, cwd):
    print("$", " ".join(str(c) for c in cmd[1:]))
    r = subprocess.run([str(c) for c in cmd], cwd=str(cwd))
    if r.returncode:
        sys.exit(f"failed: {cmd}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-db", action="store_true", help="do not rebuild the database page")
    ap.add_argument("--fresh", action="store_true",
                    help="snapshot Supabase into work/db/data/ before building the database pages")
    a = ap.parse_args()

    stash = ROOT / "build" / ".database-keep"
    if a.skip_db:
        if not (DIST / "database" / "index.html").exists():
            sys.exit("--skip-db but there is no dist/database/ to keep")
        if stash.exists():
            shutil.rmtree(stash)
        shutil.copytree(DIST / "database", stash)
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir(parents=True)

    # the library section: the shelf page, written into dist/library/ by its own pipeline.
    # build_shelf.py is also the library's check — it exits non-zero on a tag that is not
    # declared, a link that is not a url, an idea that rests on a work that is not on the
    # shelf — so a broken library fails the build rather than shipping a page that lies.
    sh([sys.executable, LIB / "build" / "build_shelf.py"], ROOT)
    # the map: the same shelf as a full-page graph, written by its own script. It reads
    # sources.json, which build_shelf.py has just written, so the order here is load-bearing.
    sh([sys.executable, LIB / "build" / "build_map.py"], ROOT)

    if a.skip_db:
        shutil.copytree(stash, DIST / "database")
        shutil.rmtree(stash)
        print("kept dist/database/")
    else:
        # the catalogue: one page per work, person and festival, plus the searchable sheets,
        # written from work/db/data/ (the snapshot of Supabase). --fresh takes a new snapshot first.
        cmd = [sys.executable, DB / "site" / "build_pages.py", "--out", DIST / "database"]
        if a.fresh:
            cmd.append("--fresh")
        sh(cmd, DB)

    # the hand-written pages: every section folder in src/ is copied in as-is, except the
    # generated ones — their page the build already wrote, and their sources stay out of dist/
    for item in sorted(SRC.iterdir()):
        if item.name in GENERATED:
            continue
        target = DIST / item.name
        if item.is_dir():
            shutil.copytree(item, target, dirs_exist_ok=True)
        else:
            shutil.copy(item, target)

    # the navigation: one header, injected now that every page — generated and hand-written — is in
    # place. A page asks for it with <!--nav domebase/section/page-->; a page that hides the
    # navigation carries no marker. It runs after the copies above so no page can miss it.
    print(f"navigation -> {nav.inject(DIST)} pages")

    files = [f for f in DIST.rglob("*") if f.is_file()]
    crlf = [f for f in files if f.suffix.lower() not in BINARY
            and b"\r" in f.read_bytes()]
    if crlf:
        print("\nREFUSING TO SHIP: these files carry carriage returns, so the bytes on the host")
        print("would differ from the bytes here. Write them with newline=\"\\n\":")
        for f in crlf:
            print(f"   {f.relative_to(ROOT)}")
        return 1
    raw = sum(f.stat().st_size for f in files)
    print(f"\ndist/ {raw / 1048576:.2f} MB in {len(files)} files")
    dbfiles = [f for f in (DIST / "database").rglob("*") if f.is_file()]
    print(f"  the database: {sum(f.name == 'index.html' for f in dbfiles)} pages, "
          f"{sum(f.stat().st_size for f in dbfiles)/1048576:.2f} MB")
    for name, label in (("index.html", "the library page: "), ("map.html", "the library map:  ")):
        lp = DIST / "library" / name
        if lp.exists():
            b = lp.read_bytes()
            print(f"  {label} {len(b)/1024:.0f} KB raw · "
                  f"{len(gzip.compress(b, 9))/1024:.0f} KB gzipped over the wire")
    print("  deploy dist/ — see DEPLOY.md")


if __name__ == "__main__":
    sys.exit(main() or 0)
