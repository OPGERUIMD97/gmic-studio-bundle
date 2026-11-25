/**
 * Ingebouwde starterset G'MIC-filters (fallback als `gmic parse_gui json` faalt).
 * GEGENEREERD door tools/gen_builtin.py uit de officiële gmic_stdlib.gmic —
 * niet met de hand aanpassen. Formaat = gmic_json_1.0 (zelfde als parse_gui json).
 */

const BUILTIN_RAW = {
  "format_version": "gmic_json_1.0",
  "gmic_version": "builtin",
  "categories": [
    {
      "name": "Details",
      "filters": [
        {
          "name": "Sharpen [Unsharp Mask]",
          "lang": "en",
          "command": "fx_unsharp",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Classic unsharp mask sharpening.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Sharpening Type",
              "default": "1",
              "pos": "1",
              "choices": {
                "0": "Gaussian",
                "1": "Bilateral"
              }
            },
            {
              "type": "float",
              "name": "Spatial Radius",
              "default": "1.25",
              "min": "0",
              "max": "20",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Bilateral Radius",
              "default": "10",
              "min": "0",
              "max": "60",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Amount",
              "default": "2",
              "min": "0",
              "max": "10",
              "pos": "4"
            },
            {
              "type": "float",
              "name": "Threshold",
              "default": "0",
              "min": "0",
              "max": "20",
              "pos": "5"
            },
            {
              "type": "float",
              "name": "Darkness Level",
              "default": "1",
              "min": "0",
              "max": "4",
              "pos": "6"
            },
            {
              "type": "float",
              "name": "Lightness Level",
              "default": "1",
              "min": "0",
              "max": "4",
              "pos": "7"
            },
            {
              "type": "int",
              "name": "Iterations",
              "default": "1",
              "min": "1",
              "max": "10",
              "pos": "8"
            },
            {
              "type": "bool",
              "name": "Negative Effect",
              "default": "0",
              "pos": "9"
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Channel(s)",
              "default": "0",
              "pos": "10",
              "choices": {
                "0": "All",
                "1": "RGBA [All]",
                "2": "RGBA [Red-Green-Blue]",
                "3": "RGBA [Red]",
                "4": "RGBA [Green]",
                "5": "RGBA [Blue]",
                "6": "RGBA [Alpha]",
                "7": "Linear RGB [All]",
                "8": "Linear RGB [Red]",
                "9": "Linear RGB [Green]",
                "10": "Linear RGB [Blue]",
                "11": "YCbCr [All]",
                "12": "YCbCr [Luminance]",
                "13": "YCbCr [Blue-Red Chrominances]",
                "14": "YCbCr [Blue Chrominance]",
                "15": "YCbCr [Red Chrominance]",
                "16": "YCbCr [Green Chrominance]",
                "17": "Lab [All]",
                "18": "Lab [Lightness]",
                "19": "Lab [ab-Chrominances]",
                "20": "Lab [a-Chrominance]",
                "21": "Lab [b-Chrominance]",
                "22": "Lch [All]",
                "23": "Lch [ch-Chrominances]",
                "24": "Lch [c-Chrominance]",
                "25": "Lch [h-Chrominance]",
                "26": "HSV [All]",
                "27": "HSV [Hue]",
                "28": "HSV [Saturation]",
                "29": "HSV [Value]",
                "30": "HSI [All]",
                "31": "HSI [Intensity]",
                "32": "HSL [All]",
                "33": "HSL [Lightness]",
                "34": "CMYK [All]",
                "35": "CMYK [Cyan-Magenta-Yellow]",
                "36": "CMYK [Cyan]",
                "37": "CMYK [Magenta]",
                "38": "CMYK [Yellow]",
                "39": "CMYK [Key]",
                "40": "YIQ [All]",
                "41": "YIQ [Luma]",
                "42": "YIQ [Chromas]",
                "43": "RYB [All]",
                "44": "RYB [Red]",
                "45": "RYB [Yellow]",
                "46": "RYB [Blue]"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Note: , This filter is inspired by the original GIMP Unsharp Mask filter, with additional parameters.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2010/12/29."
            }
          ]
        },
        {
          "name": "Sharpen [Multiscale]",
          "lang": "en",
          "command": "fx_sharpen_multiscale",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Sharpens details at multiple image scales.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Strength (%)",
              "default": "15",
              "min": "0",
              "max": "100",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Regularity (%)",
              "default": "20",
              "min": "0",
              "max": "100",
              "pos": "2"
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Channel(s)",
              "default": "0",
              "pos": "3",
              "choices": {
                "0": "All",
                "1": "RGBA [All]",
                "2": "RGBA [Red-Green-Blue]",
                "3": "RGBA [Red]",
                "4": "RGBA [Green]",
                "5": "RGBA [Blue]",
                "6": "RGBA [Alpha]",
                "7": "Linear RGB [All]",
                "8": "Linear RGB [Red]",
                "9": "Linear RGB [Green]",
                "10": "Linear RGB [Blue]",
                "11": "YCbCr [All]",
                "12": "YCbCr [Luminance]",
                "13": "YCbCr [Blue-Red Chrominances]",
                "14": "YCbCr [Blue Chrominance]",
                "15": "YCbCr [Red Chrominance]",
                "16": "YCbCr [Green Chrominance]",
                "17": "Lab [All]",
                "18": "Lab [Lightness]",
                "19": "Lab [ab-Chrominances]",
                "20": "Lab [a-Chrominance]",
                "21": "Lab [b-Chrominance]",
                "22": "Lch [All]",
                "23": "Lch [ch-Chrominances]",
                "24": "Lch [c-Chrominance]",
                "25": "Lch [h-Chrominance]",
                "26": "HSV [All]",
                "27": "HSV [Hue]",
                "28": "HSV [Saturation]",
                "29": "HSV [Value]",
                "30": "HSI [All]",
                "31": "HSI [Intensity]",
                "32": "HSL [All]",
                "33": "HSL [Lightness]",
                "34": "CMYK [All]",
                "35": "CMYK [Cyan-Magenta-Yellow]",
                "36": "CMYK [Cyan]",
                "37": "CMYK [Magenta]",
                "38": "CMYK [Yellow]",
                "39": "CMYK [Key]",
                "40": "YIQ [All]",
                "41": "YIQ [Luma]",
                "42": "YIQ [Chromas]",
                "43": "RYB [All]",
                "44": "RYB [Red]",
                "45": "RYB [Yellow]",
                "46": "RYB [Blue]"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2020/01/14."
            }
          ]
        },
        {
          "name": "Sharpen [Deblur]",
          "lang": "en",
          "command": "fx_deblur",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Generic deblurring filter.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Radius",
              "default": "2",
              "min": "0",
              "max": "20",
              "pos": "1"
            },
            {
              "type": "int",
              "name": "Iterations",
              "default": "10",
              "min": "0",
              "max": "100",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Time Step",
              "default": "20",
              "min": "0",
              "max": "50",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Smoothness",
              "default": "0.1",
              "min": "0",
              "max": "10",
              "pos": "4"
            },
            {
              "type": "choice",
              "name": "Regularization",
              "default": "1",
              "pos": "5",
              "choices": {
                "0": "Tikhonov",
                "1": "Mean Curvature",
                "2": "Total Variation"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Channel(s)",
              "default": "0",
              "pos": "6",
              "choices": {
                "0": "All",
                "1": "RGBA [All]",
                "2": "RGBA [Red-Green-Blue]",
                "3": "RGBA [Red]",
                "4": "RGBA [Green]",
                "5": "RGBA [Blue]",
                "6": "RGBA [Alpha]",
                "7": "Linear RGB [All]",
                "8": "Linear RGB [Red]",
                "9": "Linear RGB [Green]",
                "10": "Linear RGB [Blue]",
                "11": "YCbCr [All]",
                "12": "YCbCr [Luminance]",
                "13": "YCbCr [Blue-Red Chrominances]",
                "14": "YCbCr [Blue Chrominance]",
                "15": "YCbCr [Red Chrominance]",
                "16": "YCbCr [Green Chrominance]",
                "17": "Lab [All]",
                "18": "Lab [Lightness]",
                "19": "Lab [ab-Chrominances]",
                "20": "Lab [a-Chrominance]",
                "21": "Lab [b-Chrominance]",
                "22": "Lch [All]",
                "23": "Lch [ch-Chrominances]",
                "24": "Lch [c-Chrominance]",
                "25": "Lch [h-Chrominance]",
                "26": "HSV [All]",
                "27": "HSV [Hue]",
                "28": "HSV [Saturation]",
                "29": "HSV [Value]",
                "30": "HSI [All]",
                "31": "HSI [Intensity]",
                "32": "HSL [All]",
                "33": "HSL [Lightness]",
                "34": "CMYK [All]",
                "35": "CMYK [Cyan-Magenta-Yellow]",
                "36": "CMYK [Cyan]",
                "37": "CMYK [Magenta]",
                "38": "CMYK [Yellow]",
                "39": "CMYK [Key]",
                "40": "YIQ [All]",
                "41": "YIQ [Luma]",
                "42": "YIQ [Chromas]",
                "43": "RYB [All]",
                "44": "RYB [Red]",
                "45": "RYB [Yellow]",
                "46": "RYB [Blue]"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Parallel Processing",
              "default": "0",
              "pos": "7",
              "choices": {
                "0": "Auto",
                "1": "One Thread",
                "2": "Two Threads",
                "3": "Four Threads",
                "4": "Eight Threads",
                "5": "Sixteen Threads"
              }
            },
            {
              "type": "int",
              "name": "Spatial Overlap",
              "default": "24",
              "min": "0",
              "max": "256",
              "pos": "8"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2010/12/29."
            }
          ]
        }
      ]
    },
    {
      "name": "Repair",
      "filters": [
        {
          "name": "Smooth [Bilateral]",
          "lang": "en",
          "command": "fx_smooth_bilateral",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Applies a bilateral filter for edge-preserving smoothing.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Spatial Variance",
              "default": "10",
              "min": "0",
              "max": "100",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Value Variance",
              "default": "7",
              "min": "0",
              "max": "100",
              "pos": "2"
            },
            {
              "type": "int",
              "name": "Iterations",
              "default": "2",
              "min": "1",
              "max": "10",
              "pos": "3"
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Channel(s)",
              "default": "0",
              "pos": "4",
              "choices": {
                "0": "All",
                "1": "RGBA [All]",
                "2": "RGBA [Red-Green-Blue]",
                "3": "RGBA [Red]",
                "4": "RGBA [Green]",
                "5": "RGBA [Blue]",
                "6": "RGBA [Alpha]",
                "7": "Linear RGB [All]",
                "8": "Linear RGB [Red]",
                "9": "Linear RGB [Green]",
                "10": "Linear RGB [Blue]",
                "11": "YCbCr [All]",
                "12": "YCbCr [Luminance]",
                "13": "YCbCr [Blue-Red Chrominances]",
                "14": "YCbCr [Blue Chrominance]",
                "15": "YCbCr [Red Chrominance]",
                "16": "YCbCr [Green Chrominance]",
                "17": "Lab [All]",
                "18": "Lab [Lightness]",
                "19": "Lab [ab-Chrominances]",
                "20": "Lab [a-Chrominance]",
                "21": "Lab [b-Chrominance]",
                "22": "Lch [All]",
                "23": "Lch [ch-Chrominances]",
                "24": "Lch [c-Chrominance]",
                "25": "Lch [h-Chrominance]",
                "26": "HSV [All]",
                "27": "HSV [Hue]",
                "28": "HSV [Saturation]",
                "29": "HSV [Value]",
                "30": "HSI [All]",
                "31": "HSI [Intensity]",
                "32": "HSL [All]",
                "33": "HSL [Lightness]",
                "34": "CMYK [All]",
                "35": "CMYK [Cyan-Magenta-Yellow]",
                "36": "CMYK [Cyan]",
                "37": "CMYK [Magenta]",
                "38": "CMYK [Yellow]",
                "39": "CMYK [Key]",
                "40": "YIQ [All]",
                "41": "YIQ [Luma]",
                "42": "YIQ [Chromas]",
                "43": "RYB [All]",
                "44": "RYB [Red]",
                "45": "RYB [Yellow]",
                "46": "RYB [Blue]"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2013/08/27."
            }
          ]
        },
        {
          "name": "Smooth [Anisotropic]",
          "lang": "en",
          "command": "fx_smooth_anisotropic",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Smoothes image while preserving main edges, using an anisotropic diffusion PDE.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Amplitude",
              "default": "60",
              "min": "0",
              "max": "1000",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Sharpness",
              "default": "0.7",
              "min": "0",
              "max": "2",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Anisotropy",
              "default": "0.3",
              "min": "0",
              "max": "1",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Gradient Smoothness",
              "default": "0.6",
              "min": "0",
              "max": "10",
              "pos": "4"
            },
            {
              "type": "float",
              "name": "Tensor Smoothness",
              "default": "1.1",
              "min": "0",
              "max": "10",
              "pos": "5"
            },
            {
              "type": "float",
              "name": "Spatial Precision",
              "default": "0.8",
              "min": "0.1",
              "max": "2",
              "pos": "6"
            },
            {
              "type": "float",
              "name": "Angular Precision",
              "default": "30",
              "min": "1",
              "max": "180",
              "pos": "7"
            },
            {
              "type": "float",
              "name": "Value Precision",
              "default": "2",
              "min": "0.1",
              "max": "5",
              "pos": "8"
            },
            {
              "type": "choice",
              "name": "Interpolation",
              "default": "0",
              "pos": "9",
              "choices": {
                "0": "Nearest Neighbor",
                "1": "Linear",
                "2": "Runge-Kutta"
              }
            },
            {
              "type": "bool",
              "name": "Fast Approximation",
              "default": "1",
              "pos": "10"
            },
            {
              "type": "int",
              "name": "Iterations",
              "default": "1",
              "min": "1",
              "max": "10",
              "pos": "11"
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Channel(s)",
              "default": "0",
              "pos": "12",
              "choices": {
                "0": "All",
                "1": "RGBA [All]",
                "2": "RGBA [Red-Green-Blue]",
                "3": "RGBA [Red]",
                "4": "RGBA [Green]",
                "5": "RGBA [Blue]",
                "6": "RGBA [Alpha]",
                "7": "Linear RGB [All]",
                "8": "Linear RGB [Red]",
                "9": "Linear RGB [Green]",
                "10": "Linear RGB [Blue]",
                "11": "YCbCr [All]",
                "12": "YCbCr [Luminance]",
                "13": "YCbCr [Blue-Red Chrominances]",
                "14": "YCbCr [Blue Chrominance]",
                "15": "YCbCr [Red Chrominance]",
                "16": "YCbCr [Green Chrominance]",
                "17": "Lab [All]",
                "18": "Lab [Lightness]",
                "19": "Lab [ab-Chrominances]",
                "20": "Lab [a-Chrominance]",
                "21": "Lab [b-Chrominance]",
                "22": "Lch [All]",
                "23": "Lch [ch-Chrominances]",
                "24": "Lch [c-Chrominance]",
                "25": "Lch [h-Chrominance]",
                "26": "HSV [All]",
                "27": "HSV [Hue]",
                "28": "HSV [Saturation]",
                "29": "HSV [Value]",
                "30": "HSI [All]",
                "31": "HSI [Intensity]",
                "32": "HSL [All]",
                "33": "HSL [Lightness]",
                "34": "CMYK [All]",
                "35": "CMYK [Cyan-Magenta-Yellow]",
                "36": "CMYK [Cyan]",
                "37": "CMYK [Magenta]",
                "38": "CMYK [Yellow]",
                "39": "CMYK [Key]",
                "40": "YIQ [All]",
                "41": "YIQ [Luma]",
                "42": "YIQ [Chromas]",
                "43": "RYB [All]",
                "44": "RYB [Red]",
                "45": "RYB [Yellow]",
                "46": "RYB [Blue]"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2013/08/27."
            }
          ]
        },
        {
          "name": "Smooth [NL-Means]",
          "lang": "en",
          "command": "fx_smooth_nlmeans",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Applies Non-Local Means denoising.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Patch Size",
              "default": "4",
              "min": "0.5",
              "max": "10",
              "pos": "1"
            },
            {
              "type": "int",
              "name": "Spatial Bandwidth",
              "default": "4",
              "min": "3",
              "max": "13",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Tonal Bandwidth",
              "default": "10",
              "min": "1",
              "max": "50",
              "pos": "3"
            },
            {
              "type": "choice",
              "name": "Patch Measure",
              "default": "3",
              "pos": "4",
              "choices": {
                "0": "Linf-Norm",
                "1": "L1-Norm",
                "2": "L2-Norm",
                "3": "Luminance",
                "4": "Lightness",
                "5": "RGB"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Channel(s)",
              "default": "0",
              "pos": "5",
              "choices": {
                "0": "All",
                "1": "RGBA [All]",
                "2": "RGBA [Red-Green-Blue]",
                "3": "RGBA [Red]",
                "4": "RGBA [Green]",
                "5": "RGBA [Blue]",
                "6": "RGBA [Alpha]",
                "7": "Linear RGB [All]",
                "8": "Linear RGB [Red]",
                "9": "Linear RGB [Green]",
                "10": "Linear RGB [Blue]",
                "11": "YCbCr [All]",
                "12": "YCbCr [Luminance]",
                "13": "YCbCr [Blue-Red Chrominances]",
                "14": "YCbCr [Blue Chrominance]",
                "15": "YCbCr [Red Chrominance]",
                "16": "YCbCr [Green Chrominance]",
                "17": "Lab [All]",
                "18": "Lab [Lightness]",
                "19": "Lab [ab-Chrominances]",
                "20": "Lab [a-Chrominance]",
                "21": "Lab [b-Chrominance]",
                "22": "Lch [All]",
                "23": "Lch [ch-Chrominances]",
                "24": "Lch [c-Chrominance]",
                "25": "Lch [h-Chrominance]",
                "26": "HSV [All]",
                "27": "HSV [Hue]",
                "28": "HSV [Saturation]",
                "29": "HSV [Value]",
                "30": "HSI [All]",
                "31": "HSI [Intensity]",
                "32": "HSL [All]",
                "33": "HSL [Lightness]",
                "34": "CMYK [All]",
                "35": "CMYK [Cyan-Magenta-Yellow]",
                "36": "CMYK [Cyan]",
                "37": "CMYK [Magenta]",
                "38": "CMYK [Yellow]",
                "39": "CMYK [Key]",
                "40": "YIQ [All]",
                "41": "YIQ [Luma]",
                "42": "YIQ [Chromas]",
                "43": "RYB [All]",
                "44": "RYB [Red]",
                "45": "RYB [Yellow]",
                "46": "RYB [Blue]"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Parallel Processing",
              "default": "0",
              "pos": "6",
              "choices": {
                "0": "Auto",
                "1": "One Thread",
                "2": "Two Threads",
                "3": "Four Threads",
                "4": "Eight Threads",
                "5": "Sixteen Threads"
              }
            },
            {
              "type": "int",
              "name": "Spatial Overlap",
              "default": "24",
              "min": "0",
              "max": "256",
              "pos": "7"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: Jérôme Boulanger.      Latest Update: 2015/07/01."
            }
          ]
        },
        {
          "name": "Smooth [Median]",
          "lang": "en",
          "command": "fx_smooth_median",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Applies a median filter (good for salt-and-pepper noise).,"
            },
            {
              "type": "separator"
            },
            {
              "type": "int",
              "name": "Radius",
              "default": "3",
              "min": "1",
              "max": "20",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Threshold",
              "default": "255",
              "min": "0",
              "max": "255",
              "pos": "2"
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Channel(s)",
              "default": "0",
              "pos": "3",
              "choices": {
                "0": "All",
                "1": "RGBA [All]",
                "2": "RGBA [Red-Green-Blue]",
                "3": "RGBA [Red]",
                "4": "RGBA [Green]",
                "5": "RGBA [Blue]",
                "6": "RGBA [Alpha]",
                "7": "Linear RGB [All]",
                "8": "Linear RGB [Red]",
                "9": "Linear RGB [Green]",
                "10": "Linear RGB [Blue]",
                "11": "YCbCr [All]",
                "12": "YCbCr [Luminance]",
                "13": "YCbCr [Blue-Red Chrominances]",
                "14": "YCbCr [Blue Chrominance]",
                "15": "YCbCr [Red Chrominance]",
                "16": "YCbCr [Green Chrominance]",
                "17": "Lab [All]",
                "18": "Lab [Lightness]",
                "19": "Lab [ab-Chrominances]",
                "20": "Lab [a-Chrominance]",
                "21": "Lab [b-Chrominance]",
                "22": "Lch [All]",
                "23": "Lch [ch-Chrominances]",
                "24": "Lch [c-Chrominance]",
                "25": "Lch [h-Chrominance]",
                "26": "HSV [All]",
                "27": "HSV [Hue]",
                "28": "HSV [Saturation]",
                "29": "HSV [Value]",
                "30": "HSI [All]",
                "31": "HSI [Intensity]",
                "32": "HSL [All]",
                "33": "HSL [Lightness]",
                "34": "CMYK [All]",
                "35": "CMYK [Cyan-Magenta-Yellow]",
                "36": "CMYK [Cyan]",
                "37": "CMYK [Magenta]",
                "38": "CMYK [Yellow]",
                "39": "CMYK [Key]",
                "40": "YIQ [All]",
                "41": "YIQ [Luma]",
                "42": "YIQ [Chromas]",
                "43": "RYB [All]",
                "44": "RYB [Red]",
                "45": "RYB [Yellow]",
                "46": "RYB [Blue]"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2010/12/29."
            }
          ]
        },
        {
          "name": "Smooth [Skin]",
          "lang": "en",
          "command": "fx_smooth_skin",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Smoothes skin tones while retaining texture.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Step 1: Skin detection"
            },
            {
              "type": "choice",
              "name": "Skin Estimation",
              "default": "2",
              "pos": "1",
              "choices": {
                "0": "None",
                "1": "Manual",
                "2": "Automatic"
              }
            },
            {
              "type": "float",
              "name": "Tolerance",
              "default": "0.5",
              "min": "0",
              "max": "1",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Smoothness",
              "default": "1",
              "min": "0",
              "max": "5",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Threshold",
              "default": "1",
              "min": "0",
              "max": "10",
              "pos": "4"
            },
            {
              "type": "bool",
              "name": "Pre-Normalize Image",
              "default": "1",
              "pos": "5"
            },
            {
              "type": "float",
              "name": "X-Coordinate [Manual]",
              "default": "50",
              "min": "0",
              "max": "100",
              "pos": "6"
            },
            {
              "type": "float",
              "name": "Y-Coordinate [Manual]",
              "default": "50",
              "min": "0",
              "max": "100",
              "pos": "7"
            },
            {
              "type": "float",
              "name": "Radius [Manual]",
              "default": "5",
              "min": "0",
              "max": "25",
              "pos": "8"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Step 2: Medium scale smoothing"
            },
            {
              "type": "float",
              "name": "Base Scale",
              "default": "2",
              "min": "0",
              "max": "10",
              "pos": "9"
            },
            {
              "type": "float",
              "name": "Fine Scale",
              "default": "0.2",
              "min": "0",
              "max": "0.8",
              "pos": "10"
            },
            {
              "type": "float",
              "name": "Smoothness",
              "default": "3",
              "min": "0",
              "max": "10",
              "pos": "11"
            },
            {
              "type": "choice",
              "name": "Smoothness Type",
              "default": "1",
              "pos": "12",
              "choices": {
                "0": "Gaussian",
                "1": "Bilateral"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Step 3: Details enhancement"
            },
            {
              "type": "float",
              "name": "Gain",
              "default": "0.05",
              "min": "0",
              "max": "0.5",
              "pos": "13"
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Preview Data",
              "default": "5",
              "pos": "14",
              "choices": {
                "0": "Skin Mask",
                "1": "Base Scale",
                "2": "Medium Scale (Original)",
                "3": "Medium Scale (Smoothed)",
                "4": "Fine Scale",
                "5": "Result Image"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "choice",
              "name": "Preview Type",
              "default": "0",
              "pos": "15",
              "choices": {
                "0": "Full",
                "1": "Forward Horizontal",
                "2": "Forward Vertical",
                "3": "Backward Horizontal",
                "4": "Backward Vertical",
                "5": "Duplicate Top",
                "6": "Duplicate Left",
                "7": "Duplicate Bottom",
                "8": "Duplicate Right",
                "9": "Duplicate Horizontal",
                "10": "Duplicate Vertical",
                "11": "Checkered",
                "12": "Checkered Inverse"
              }
            },
            {
              "type": "point",
              "name": "Preview Split",
              "position": "50,50",
              "pos": "16"
            },
            {
              "type": "separator"
            },
            {
              "type": "link",
              "name": "url"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2013/12/20."
            }
          ]
        }
      ]
    },
    {
      "name": "Colors",
      "filters": [
        {
          "name": "Boost Chromaticity",
          "lang": "en",
          "command": "fx_boost_chroma",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Increases or decreases the intensity of colors without affecting luminance.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Amplitude (%)",
              "default": "50",
              "min": "0",
              "max": "100",
              "pos": "1"
            },
            {
              "type": "choice",
              "name": "Color Space",
              "default": "0",
              "pos": "2",
              "choices": {
                "0": "YCbCr (Distinct)",
                "1": "YCbCr (Mixed)",
                "2": "Lab (Distinct)",
                "3": "Lab (Mixed)"
              }
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2016/07/19."
            }
          ]
        },
        {
          "name": "Retinex",
          "lang": "en",
          "command": "fx_retinex",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Enhances dynamic range to simulate human vision (Retinex theory).,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Strength (%)",
              "default": "75",
              "min": "0",
              "max": "100",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Value Offset",
              "default": "16",
              "min": "1",
              "max": "256",
              "pos": "2"
            },
            {
              "type": "choice",
              "name": "Color Space",
              "default": "1",
              "pos": "3",
              "choices": {
                "0": "HSI",
                "1": "HSV",
                "2": "Lab",
                "3": "Linear RGB",
                "4": "RGB",
                "5": "YCbCr"
              }
            },
            {
              "type": "float",
              "name": "Min Cut (%)",
              "default": "1",
              "min": "0",
              "max": "100",
              "pos": "4"
            },
            {
              "type": "float",
              "name": "Max Cut (%)",
              "default": "1",
              "min": "0",
              "max": "100",
              "pos": "5"
            },
            {
              "type": "float",
              "name": "Regularization",
              "default": "5",
              "min": "0",
              "max": "32",
              "pos": "6"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Low Scale",
              "default": "15",
              "min": "1",
              "max": "512",
              "pos": "7"
            },
            {
              "type": "float",
              "name": "Middle Scale",
              "default": "80",
              "min": "1",
              "max": "512",
              "pos": "8"
            },
            {
              "type": "float",
              "name": "High Scale",
              "default": "250",
              "min": "1",
              "max": "512",
              "pos": "9"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Note: This filter implements the Multiscale Color Retinex algorithm,, as described in:"
            },
            {
              "type": "link",
              "name": "url"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2016/09/13."
            }
          ]
        }
      ]
    },
    {
      "name": "Lights & Shadows",
      "filters": [
        {
          "name": "Equalize Shadow",
          "lang": "en",
          "command": "fx_equalize_shadow",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Boosts brightness in shadow areas.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Amplitude",
              "default": "1",
              "min": "0",
              "max": "1",
              "pos": "1"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Authors: Francois Grassard and David Tschumperlé., Latest Update: 2021/03/23."
            }
          ]
        },
        {
          "name": "Relief Light",
          "lang": "en",
          "command": "fx_light_relief",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Simulates light shining on a relief surface.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Ambient Lightness",
              "default": "0.3",
              "min": "0",
              "max": "5",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Specular Lightness",
              "default": "0.2",
              "min": "0",
              "max": "2",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Specular Size",
              "default": "0.2",
              "min": "0",
              "max": "1",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Darkness",
              "default": "0",
              "min": "0",
              "max": "1",
              "pos": "4"
            },
            {
              "type": "float",
              "name": "Light Smoothness",
              "default": "1",
              "min": "0",
              "max": "5",
              "pos": "5"
            },
            {
              "type": "point",
              "name": "XY-Light",
              "position": "50,50",
              "pos": "6"
            },
            {
              "type": "float",
              "name": "Z-Light",
              "default": "5",
              "min": "0",
              "max": "20",
              "pos": "8"
            },
            {
              "type": "float",
              "name": "Z-Scale",
              "default": "0.5",
              "min": "0",
              "max": "3",
              "pos": "9"
            },
            {
              "type": "bool",
              "name": "Opacity as Heightmap",
              "default": "0",
              "pos": "10"
            },
            {
              "type": "float",
              "name": "Image Smoothness",
              "default": "0",
              "min": "0",
              "max": "10",
              "pos": "11"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2010/12/29."
            }
          ]
        }
      ]
    },
    {
      "name": "Artistic",
      "filters": [
        {
          "name": "Highlight Bloom",
          "lang": "en",
          "command": "fx_highlight_bloom",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Enhances image highlights in a smooth, artistic way.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Details Strength (%)",
              "default": "90",
              "min": "0",
              "max": "400",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Details Scale",
              "default": "60",
              "min": "0",
              "max": "255",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Smoothness",
              "default": "60",
              "min": "0",
              "max": "255",
              "pos": "3"
            },
            {
              "type": "int",
              "name": "Highlight (%)",
              "default": "30",
              "min": "0",
              "max": "100",
              "pos": "4"
            },
            {
              "type": "float",
              "name": "Contrast (%)",
              "default": "20",
              "min": "0",
              "max": "100",
              "pos": "5"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2016/10/24."
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "This effect has been inspired by:"
            },
            {
              "type": "link",
              "name": "url"
            }
          ]
        },
        {
          "name": "Painting",
          "lang": "en",
          "command": "fx_painting",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Converts the photo into a generic painting style.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "int",
              "name": "Abstraction",
              "default": "5",
              "min": "1",
              "max": "10",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Details Scale",
              "default": "2.5",
              "min": "0",
              "max": "5",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Color",
              "default": "1.5",
              "min": "0",
              "max": "4",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Smoothness",
              "default": "50",
              "min": "0",
              "max": "1000",
              "pos": "4"
            },
            {
              "type": "bool",
              "name": "Sharpen Shades",
              "default": "1",
              "pos": "5"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Authors: Lyle Kroll, Angelo Lama and David Tschumperlé., Latest Update: 2011/02/28."
            }
          ]
        }
      ]
    },
    {
      "name": "Black & White",
      "filters": [
        {
          "name": "Pencil",
          "lang": "en",
          "command": "fx_pencilbw",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Simulates a standard pencil drawing.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Size",
              "default": "0.3",
              "min": "0",
              "max": "5",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Amplitude",
              "default": "60",
              "min": "0",
              "max": "200",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Hue",
              "default": "0",
              "min": "0",
              "max": "360",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Saturation",
              "default": "0",
              "min": "0",
              "max": "1",
              "pos": "4"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2013/03/05."
            }
          ]
        }
      ]
    },
    {
      "name": "Contours",
      "filters": [
        {
          "name": "Edges",
          "lang": "en",
          "command": "fx_edges",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Generic edge detection filter.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Smoothness",
              "default": "0",
              "min": "0",
              "max": "10",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Threshold",
              "default": "15",
              "min": "0",
              "max": "50",
              "pos": "2"
            },
            {
              "type": "bool",
              "name": "Negative Colors",
              "default": "0",
              "pos": "3"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2010/12/29."
            }
          ]
        },
        {
          "name": "Difference of Gaussians",
          "lang": "en",
          "command": "fx_dog",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Highlights edges using the Difference of Gaussians method.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "1st Variance",
              "default": "1.4",
              "min": "0",
              "max": "5",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "2nd Variance",
              "default": "1.5",
              "min": "0",
              "max": "5",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Threshold",
              "default": "0",
              "min": "0",
              "max": "49",
              "pos": "3"
            },
            {
              "type": "bool",
              "name": "Negative Colors",
              "default": "0",
              "pos": "4"
            },
            {
              "type": "bool",
              "name": "Monochrome",
              "default": "1",
              "pos": "5"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2010/12/29."
            }
          ]
        }
      ]
    },
    {
      "name": "Frames",
      "filters": [
        {
          "name": "Frame [Fuzzy]",
          "lang": "en",
          "command": "fx_frame_fuzzy",
          "command_preview": "",
          "parameters": [
            {
              "type": "note",
              "text": "Description: Adds a fuzzy, irregular border.,"
            },
            {
              "type": "separator"
            },
            {
              "type": "float",
              "name": "Horizontal Size (%)",
              "default": "5",
              "min": "0",
              "max": "100",
              "pos": "1"
            },
            {
              "type": "float",
              "name": "Vertical Size (%)",
              "default": "5",
              "min": "0",
              "max": "100",
              "pos": "2"
            },
            {
              "type": "float",
              "name": "Fuzziness",
              "default": "10",
              "min": "0",
              "max": "40",
              "pos": "3"
            },
            {
              "type": "float",
              "name": "Smoothness",
              "default": "1",
              "min": "0",
              "max": "5",
              "pos": "4"
            },
            {
              "type": "color",
              "name": "Color",
              "default": "255,255,255,255",
              "pos": "5"
            },
            {
              "type": "separator"
            },
            {
              "type": "note",
              "text": "Author: David Tschumperlé.      Latest Update: 2010/12/29."
            }
          ]
        }
      ]
    }
  ]
};

module.exports = { BUILTIN_RAW };
