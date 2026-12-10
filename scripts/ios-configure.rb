# Configures the generated Capacitor iOS project for Puff:
# - Sign in with Apple entitlement
# - display name, permission texts, export compliance
# Runs on the macOS CI runner (needs the "xcodeproj" gem).
require "xcodeproj"

root = File.expand_path("../ios/App", __dir__)
project_path = File.join(root, "App.xcodeproj")
project = Xcodeproj::Project.open(project_path)
target = project.targets.find { |t| t.name == "App" } or abort("App target not found")

# entitlements
ent_path = File.join(root, "App", "App.entitlements")
File.write(ent_path, <<~PLIST)
  <?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0">
  <dict>
    <key>com.apple.developer.applesignin</key>
    <array><string>Default</string></array>
  </dict>
  </plist>
PLIST
group = project.main_group.find_subpath("App", false)
group.new_file("App.entitlements") unless group.files.any? { |f| f.path == "App.entitlements" }
target.build_configurations.each do |config|
  config.build_settings["CODE_SIGN_ENTITLEMENTS"] = "App/App.entitlements"
  config.build_settings["PRODUCT_BUNDLE_IDENTIFIER"] = "com.shaygu.puff"
  config.build_settings["MARKETING_VERSION"] = ENV.fetch("PUFF_VERSION_NAME", "2.0.0")
  config.build_settings["CURRENT_PROJECT_VERSION"] = ENV.fetch("PUFF_BUILD_NUMBER", "20")
  config.build_settings["TARGETED_DEVICE_FAMILY"] = "1" # iPhone only for v1
end
project.save
puts "Configured #{project_path}"
