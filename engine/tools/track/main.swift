// Where the faces are, frame after frame, and how their mouths move: what a clip's framing
// follows (src/clips/framing.ts). Frames come in as raw BGRA on standard input, all the same
// size; one JSON line goes out per frame, boxes in 0 to 1 from the top left.
// Usage: ffmpeg ... -f rawvideo -pix_fmt bgra - | track <width> <height>
import CoreVideo
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count == 3, let width = Int(args[1]), let height = Int(args[2]), width > 0, height > 0 else {
  FileHandle.standardError.write(Data("track: usage: track <width> <height> < frames.bgra\n".utf8))
  exit(1)
}
let bytes = width * height * 4

// One whole frame from the pipe, or nil at its end.
func frame() -> Data? {
  var out = Data(capacity: bytes)
  while out.count < bytes {
    guard let part = try? FileHandle.standardInput.read(upToCount: bytes - out.count), !part.isEmpty else { return nil }
    out.append(part)
  }
  return out
}

// The mouth's opening against the face's height: the lips' inner gap, which opens and closes
// with speech and doesn't change when the head comes closer.
func opening(_ face: VNFaceObservation, _ size: CGSize) -> Double? {
  guard let lips = face.landmarks?.innerLips?.pointsInImage(imageSize: size), lips.count > 3 else { return nil }
  let ys = lips.map(\.y)
  let tall = face.boundingBox.height * size.height
  return tall > 0 ? Double((ys.max()! - ys.min()!) / tall) : nil
}

// Which way the face points, in degrees: 0 upright, 90 when it was turned a quarter clockwise,
// -90 the other way, 180 upside down. From the eyes to the mouth, which nothing else confuses.
func leaning(_ face: VNFaceObservation, _ size: CGSize) -> Double? {
  func middle(_ r: VNFaceLandmarkRegion2D?) -> CGPoint? {
    guard let p = r?.pointsInImage(imageSize: size), !p.isEmpty else { return nil }
    return CGPoint(x: p.map(\.x).reduce(0, +) / CGFloat(p.count), y: p.map(\.y).reduce(0, +) / CGFloat(p.count))
  }
  guard let l = middle(face.landmarks?.leftEye), let r = middle(face.landmarks?.rightEye), let m = middle(face.landmarks?.outerLips) else { return nil }
  // Vision counts y upwards: an upright face goes from the eyes down to the mouth.
  let dx = m.x - (l.x + r.x) / 2, dy = m.y - (l.y + r.y) / 2
  return Double(atan2(-dx, -dy)) * 180 / .pi
}

func round4(_ x: Double) -> Double { (x * 10000).rounded() / 10000 }

let size = CGSize(width: width, height: height)
while let data = frame() {
  autoreleasepool {
    var found: [[String: Any]] = []
    var bufferOut: CVPixelBuffer?
    CVPixelBufferCreate(nil, width, height, kCVPixelFormatType_32BGRA, nil, &bufferOut)
    if let buffer = bufferOut {
      CVPixelBufferLockBaseAddress(buffer, [])
      let base = CVPixelBufferGetBaseAddress(buffer)!
      let stride = CVPixelBufferGetBytesPerRow(buffer)
      data.withUnsafeBytes { raw in
        for y in 0..<height { memcpy(base + y * stride, raw.baseAddress! + y * width * 4, width * 4) }
      }
      CVPixelBufferUnlockBaseAddress(buffer, [])
      let handler = VNImageRequestHandler(cvPixelBuffer: buffer)
      // The newest detector finds turned and small faces, and says how far they are turned.
      let boxes = VNDetectFaceRectanglesRequest()
      try? handler.perform([boxes])
      let marks = VNDetectFaceLandmarksRequest()
      marks.inputFaceObservations = boxes.results
      if !(boxes.results ?? []).isEmpty { try? handler.perform([marks]) }
      for face in marks.results ?? [] where face.confidence > 0.4 {
        let b = face.boundingBox
        var one: [String: Any] = ["x": round4(Double(b.minX)), "y": round4(Double(1 - b.maxY)), "w": round4(Double(b.width)), "h": round4(Double(b.height)), "c": round4(Double(face.confidence))]
        if let m = opening(face, size) { one["m"] = round4(m) }
        if let yaw = face.yaw?.doubleValue { one["yaw"] = round4(yaw) }
        if let lean = leaning(face, size) { one["lean"] = lean.rounded() }
        found.append(one)
      }
    }
    let line = (try? JSONSerialization.data(withJSONObject: ["faces": found])) ?? Data("{\"faces\":[]}".utf8)
    FileHandle.standardOutput.write(line + Data("\n".utf8))
  }
}
