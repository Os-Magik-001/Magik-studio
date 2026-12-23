// What is on a still, for choosing and laying out covers, and the person cut out of one.
// Usage: look faces <image>...            one JSON line per image, boxes in 0 to 1 from the top left
//        look matte <image> <out.png>     white = person, black = background, at the image's size
import CoreImage
import Foundation
import Vision

struct Failure: Error, CustomStringConvertible {
  let description: String
  init(_ description: String) { self.description = description }
}

func load(_ path: String) throws -> CIImage {
  guard let image = CIImage(contentsOf: URL(fileURLWithPath: path), options: [.applyOrientationProperty: true]) else {
    throw Failure("can't read \(path)")
  }
  return image
}

// Vision counts from the bottom left; the engine from the top left.
func box(_ r: CGRect) -> [String: Double] {
  ["x": Double(r.minX), "y": Double(1 - r.maxY), "w": Double(r.width), "h": Double(r.height)]
}

// How open an eye or a mouth is: its height over its width.
func openness(_ region: VNFaceLandmarkRegion2D?, in size: CGSize) -> Double? {
  guard let points = region?.pointsInImage(imageSize: size), points.count > 2 else { return nil }
  let xs = points.map(\.x), ys = points.map(\.y)
  let width = xs.max()! - xs.min()!
  return width > 0 ? Double((ys.max()! - ys.min()!) / width) : nil
}

func faces(_ path: String) throws -> String {
  let image = try load(path)
  let marks = VNDetectFaceLandmarksRequest()
  let quality = VNDetectFaceCaptureQualityRequest()
  let text = VNRecognizeTextRequest()
  text.recognitionLevel = .fast
  text.usesLanguageCorrection = false
  try VNImageRequestHandler(ciImage: image).perform([marks, quality, text])
  let size = image.extent.size
  let scored = quality.results ?? []
  let found: [[String: Any]] = (marks.results ?? []).filter { $0.confidence > 0.5 }.map { face in
    var out: [String: Any] = box(face.boundingBox)
    let eyes = [openness(face.landmarks?.leftEye, in: size), openness(face.landmarks?.rightEye, in: size)].compactMap { $0 }
    if !eyes.isEmpty { out["eyes"] = eyes.reduce(0, +) / Double(eyes.count) }
    if let mouth = openness(face.landmarks?.innerLips, in: size) { out["mouth"] = mouth }
    if let yaw = face.yaw?.doubleValue { out["yaw"] = yaw }
    let near = scored.min { abs($0.boundingBox.midX - face.boundingBox.midX) + abs($0.boundingBox.midY - face.boundingBox.midY) < abs($1.boundingBox.midX - face.boundingBox.midX) + abs($1.boundingBox.midY - face.boundingBox.midY) }
    if let q = near?.faceCaptureQuality { out["quality"] = Double(q) }
    return out
  }
  let words: [[String: Any]] = (text.results ?? []).compactMap { line in
    guard let best = line.topCandidates(1).first, best.confidence > 0.4 else { return nil }
    var out: [String: Any] = box(line.boundingBox)
    out["text"] = best.string
    return out
  }
  let json = try JSONSerialization.data(withJSONObject: ["file": path, "width": Double(size.width), "height": Double(size.height), "faces": found, "text": words])
  return String(decoding: json, as: UTF8.self)
}

func matte(_ input: String, _ output: String) throws {
  let image = try load(input)
  let handler = VNImageRequestHandler(ciImage: image)
  var mask: CVPixelBuffer?
  // The newer cut-out keeps hair and hands better; the older one stands in on older systems.
  if #available(macOS 14.0, *) {
    let request = VNGeneratePersonInstanceMaskRequest()
    try? handler.perform([request])
    if let found = request.results?.first, !found.allInstances.isEmpty {
      mask = try? found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler)
    }
  }
  if mask == nil {
    let request = VNGeneratePersonSegmentationRequest()
    request.qualityLevel = .accurate
    request.outputPixelFormat = kCVPixelFormatType_OneComponent8
    try handler.perform([request])
    mask = request.results?.first?.pixelBuffer
  }
  guard let mask else { throw Failure("no person found") }
  var picture = CIImage(cvPixelBuffer: mask)
  picture = picture.transformed(by: CGAffineTransform(scaleX: image.extent.width / picture.extent.width, y: image.extent.height / picture.extent.height))
  let context = CIContext(options: [.workingColorSpace: NSNull()])
  try context.writePNGRepresentation(of: picture, to: URL(fileURLWithPath: output), format: .L8, colorSpace: CGColorSpaceCreateDeviceGray())
}

do {
  let args = Array(CommandLine.arguments.dropFirst())
  switch args.first {
  case "faces" where args.count > 1:
    for path in args.dropFirst() { print(try faces(path)) }
  case "matte" where args.count == 3:
    try matte(args[1], args[2])
  default:
    throw Failure("usage: look faces <image>... | look matte <image> <out.png>")
  }
} catch {
  FileHandle.standardError.write(Data("look: \(error)\n".utf8))
  exit(1)
}
