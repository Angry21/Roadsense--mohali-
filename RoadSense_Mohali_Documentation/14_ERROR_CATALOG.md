# Error Catalog

| Code | Meaning | User message | Recovery |
|---|---|---|---|
| IMG_REQUIRED | No image | Please add a road photo. | Select/capture |
| IMG_INVALID | Unsupported/corrupt | This image could not be read. | Retake |
| IMG_TOO_LARGE | Oversized | Image is too large. | Choose another |
| GPS_DENIED | Location denied | Location access is needed for routing. | Retry / continue unrouted |
| GPS_INVALID | Bad coordinate | We could not validate the location. | Retry |
| GPS_OUTSIDE | Outside Mohali | This location is outside the current supported area. | Continue only if manual route exists |
| AI_TIMEOUT | AI timed out | Analysis took too long. | Retry |
| AI_UNAVAILABLE | Provider unavailable | AI analysis is temporarily unavailable. | Retry later |
| AI_INVALID_JSON | Bad AI output | We could not safely interpret the analysis. | Retry |
| AI_REVIEW | Ambiguous image | The image needs your review. | Retake or continue carefully |
| ROUTE_UNAVAILABLE | No route | We could not safely determine an official route. | Manual official channel |
| DUPLICATE | Probable duplicate | A similar recent report already exists. | View / report anyway |
| DB_UNAVAILABLE | Database unavailable | Your report could not be saved. | Retry |
| REPORT_NOT_FOUND | Report not found | The requested report could not be found. | Check report list |
| HANDOFF_FAILED | Official channel failed to open | We could not open the official channel. | Copy details manually |
| REFERENCE_INVALID | Bad reference ID | Please check the reference number. | Edit |
