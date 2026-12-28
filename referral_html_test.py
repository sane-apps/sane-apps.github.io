"""Check the links a visitor or crawler sees before JavaScript runs."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import unittest


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.checkouts = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "script":
            self.scripts.append(attributes.get("src"))
        if tag == "a":
            dest = urlsplit(attributes.get("href", ""))
            if dest.hostname in {"go.saneapps.com", "apps.apple.com"}:
                self.checkouts.append((dest, set(attributes.get("rel", "").split())))


class ReferralHTML(unittest.TestCase):
    def test_checkout_links(self):
        for page, count in (("index.html", 8), ("bundle.html", 2),
                            ("license-kit/index.html", 3), ("leaving-lemon-squeezy.html", 1)):
            with self.subTest(page=page):
                links = Links()
                links.feed(Path(page).read_text())
                self.assertEqual(links.scripts.count("/assets/referral.js"), 1)
                self.assertGreaterEqual(len(links.checkouts), count)
                for url, rel in links.checkouts:
                    self.assertTrue({"nofollow", "sponsored", "noopener"} <= rel, url.geturl())


if __name__ == "__main__":
    unittest.main()
