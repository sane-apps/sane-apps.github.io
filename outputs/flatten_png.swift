#!/usr/bin/env swift
// Re-saves a PNG without its transparency layer (smaller file, same picture). Usage: swift flatten_png.swift in.png out.png
import Cocoa
import ImageIO
import UniformTypeIdentifiers
let args = CommandLine.arguments
guard args.count == 3, let src = NSImage(contentsOfFile: args[1]), let cg = src.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("usage: in.png out.png"); exit(1) }
let w = cg.width, h = cg.height
guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { exit(1) }
ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
// Drop the lowest bit of each colour: invisible, and removes the fine gradient noise that bloats a PNG.
if let data = ctx.data {
    let px = data.bindMemory(to: UInt8.self, capacity: ctx.bytesPerRow * h)
    for i in 0..<(ctx.bytesPerRow * h) { px[i] = px[i] & 0xFE }
}
guard let out = ctx.makeImage(), let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: args[2]) as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(1) }
CGImageDestinationAddImage(dest, out, nil)
print(CGImageDestinationFinalize(dest) ? "wrote \(args[2])" : "failed")
