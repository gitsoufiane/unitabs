# Turns the Chrome manifest into the Safari manifest. Keep both in one file of truth: manifest.json.
# Safari has no tab groups and ignores minimum_chrome_version.
# Safari returns an empty tab URL without host permission (MDN: tabs.Tab.url), so it needs <all_urls>.
# scripting: Safari marks duplicate tabs with a colored dot in the page title instead of tab groups.
del(.minimum_chrome_version)
| .permissions = (.permissions - ["tabGroups"] + ["scripting"])
| .host_permissions = ["<all_urls>"]
| .browser_specific_settings = { safari: { strict_min_version: "16.4" } }
