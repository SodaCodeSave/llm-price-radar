// Windows / Linux / macOS 入口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    llm_price_radar_lib::run()
}
