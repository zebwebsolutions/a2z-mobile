import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Switch,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
  Modal,
  TouchableOpacity,
} from "react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import { api } from "@/src/services/api";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useScanStore } from "@/src/stores/scan.store";
import { useAuthStore } from "@/src/store/auth.store";

interface Store { id: number; name: string; }
interface Category { id: number; name: string; parent_id?: number; }
interface Brand { id: number; name: string; }
interface Specification { key: string; value: string; }
interface GalleryImage { uri: string; name: string; type: string; size?: number; }
interface InventoryUnit { id?: string; imei1: string; imei2: string; serialNumber: string; barcode: string; }

interface ProductFormProps {
  mode: "create" | "edit";
  initialData?: any;
  loading?: boolean;
  onSubmit: (formData: FormData) => Promise<void>;
  paddingTop?: number;
}

type FormCache = {
  cacheKey: string;
  stores: Store[];
  categories: Category[];
  brands: Brand[];
} | null;
let formDataCache: FormCache = null;
const MAX_IMAGE_SIZE_BYTES = 4096 * 1024;
const emptyUnit = (): InventoryUnit => ({
  imei1: "",
  imei2: "",
  serialNumber: "",
  barcode: "",
});

type CreateProductDraft = {
  storeId: string; parentCategoryId: string; categoryId: string; brandId: string;
  name: string; description: string; price: string; costPrice: string; stock: string;
  sku: string; barcode: string; mainImage: GalleryImage | null; galleryImages: GalleryImage[];
  specifications: Specification[]; inventoryUnits: InventoryUnit[];
  isUsed: boolean; conditionGrade: string; batteryHealth: string;
  imei: string; warrantyDays: string; boxAvailable: boolean; cableAvailable: boolean;
  chargerAvailable: boolean; headphonesAvailable: boolean;
};

let createProductDraft: CreateProductDraft | null = null;
export function clearCreateProductDraft() { createProductDraft = null; }

export default function ProductForm({
  mode, initialData, loading = false, onSubmit, paddingTop = 0,
}: ProductFormProps) {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);

  const [storeId, setStoreId] = useState("");
  const [parentCategoryId, setParentCategoryId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [stock, setStock] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const barcodeInputRef = useRef<TextInput>(null);

  const insets = useSafeAreaInsets();
  const scannedBarcode = useScanStore((s) => s.barcode);
  const clearScannedBarcode = useScanStore((s) => s.clear);

  const [mainImage, setMainImage] = useState<GalleryImage | null>(null);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [specifications, setSpecifications] = useState<Specification[]>([]);
  const [inventoryUnits, setInventoryUnits] = useState<InventoryUnit[]>([]);
  const [isUsed, setIsUsed] = useState(false);
  const [conditionGrade, setConditionGrade] = useState("");
  const [batteryHealth, setBatteryHealth] = useState("");
  const [imei, setImei] = useState("");
  const [warrantyDays, setWarrantyDays] = useState("");
  const [boxAvailable, setBoxAvailable] = useState(false);
  const [cableAvailable, setCableAvailable] = useState(false);
  const [chargerAvailable, setChargerAvailable] = useState(false);
  const [headphonesAvailable, setHeadphonesAvailable] = useState(false);

  const [stores, setStores] = useState<Store[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [showStoreModal, setShowStoreModal] = useState(false);
  const [showConditionModal, setShowConditionModal] = useState(false);
  const [showMainCategoryModal, setShowMainCategoryModal] = useState(false);
  const [showSubcategoryModal, setShowSubcategoryModal] = useState(false);
  const [showBrandModal, setShowBrandModal] = useState(false);

  const placeholderTextColor = "#6b7280";
  const draftHydrated = useRef(false);
  const appliedProductId = useRef<number | string | null>(null);

  const focusBarcodeInput = useCallback(() => {
    setTimeout(() => { barcodeInputRef.current?.focus(); }, 250);
  }, []);

  const normalizeSpecifications = (raw: unknown): Specification[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map((item: any) => ({ key: String(item?.key ?? ""), value: String(item?.value ?? "") }))
        .filter((item) => item.key || item.value);
    }
    if (typeof raw === "object") {
      return Object.entries(raw as Record<string, unknown>)
        .map(([key, value]) => ({ key: String(key), value: value == null ? "" : String(value) }))
        .filter((item) => item.key || item.value);
    }
    return [];
  };

  const normalizeInventoryUnits = (raw: unknown): InventoryUnit[] => {
    if (!Array.isArray(raw)) return [];

    return raw
      .map((item: any) => ({
        id: item?.id == null ? undefined : String(item.id),
        imei1: String(item?.imei_1 ?? item?.imei1 ?? ""),
        imei2: String(item?.imei_2 ?? item?.imei2 ?? ""),
        serialNumber: String(item?.serial_number ?? item?.serialNumber ?? ""),
        barcode: String(item?.barcode ?? ""),
      }))
      .filter((item) => item.id || item.imei1 || item.imei2 || item.serialNumber || item.barcode);
  };

  const isPhoneLikeCategory = (categoryIdValue: string) => {
    if (!categoryIdValue) return false;
    const category = categories.find((item) => String(item.id) === categoryIdValue);
    const needle = String(category?.name ?? "").toLowerCase();

    return needle.includes("phone")
      || needle.includes("mobile")
      || needle.includes("smartphone")
      || needle.includes("iphone");
  };

  const usesUnitTracking = isPhoneLikeCategory(parentCategoryId) || inventoryUnits.length > 0;
  const formCacheKey = `${String(authUser?.id ?? "guest")}:${String(authUser?.role ?? "unknown")}:${String(authUser?.store_id ?? "none")}`;

  useEffect(() => {
    if (!scannedBarcode) return;
    setBarcode(String(scannedBarcode));
    clearScannedBarcode();
    focusBarcodeInput();
  }, [scannedBarcode, clearScannedBarcode, focusBarcodeInput]);

  useEffect(() => {
    if (usesUnitTracking) {
      setStock(String(inventoryUnits.length));
    }
  }, [usesUnitTracking, inventoryUnits.length]);

  useEffect(() => {
    if (mode !== "create") { draftHydrated.current = true; return; }
    if (createProductDraft) {
      setStoreId(createProductDraft.storeId);
      setParentCategoryId(createProductDraft.parentCategoryId);
      setCategoryId(createProductDraft.categoryId);
      setBrandId(createProductDraft.brandId);
      setName(createProductDraft.name);
      setDescription(createProductDraft.description);
      setPrice(createProductDraft.price);
      setCostPrice(createProductDraft.costPrice);
      setStock(createProductDraft.stock);
      setSku(createProductDraft.sku);
      setBarcode(createProductDraft.barcode);
      setMainImage(createProductDraft.mainImage);
      setGalleryImages(createProductDraft.galleryImages);
      setSpecifications(createProductDraft.specifications);
      setInventoryUnits(createProductDraft.inventoryUnits);
      setIsUsed(createProductDraft.isUsed);
      setConditionGrade(createProductDraft.conditionGrade);
      setBatteryHealth(createProductDraft.batteryHealth);
      setImei(createProductDraft.imei);
      setWarrantyDays(createProductDraft.warrantyDays);
      setBoxAvailable(createProductDraft.boxAvailable);
      setCableAvailable(createProductDraft.cableAvailable);
      setChargerAvailable(createProductDraft.chargerAvailable);
      setHeadphonesAvailable(createProductDraft.headphonesAvailable);
    }
    draftHydrated.current = true;
  }, [mode]);

  useEffect(() => {
    if (mode !== "create" || !draftHydrated.current) return;
    createProductDraft = {
      storeId, parentCategoryId, categoryId, brandId, name, description,
      price, costPrice, stock, sku, barcode, mainImage, galleryImages,
      specifications, inventoryUnits, isUsed, conditionGrade, batteryHealth, imei,
      warrantyDays, boxAvailable, cableAvailable, chargerAvailable, headphonesAvailable,
    };
  }, [
    mode, storeId, parentCategoryId, categoryId, brandId, name, description,
    price, costPrice, stock, sku, barcode, mainImage, galleryImages,
    specifications, inventoryUnits, isUsed, conditionGrade, batteryHealth, imei,
    warrantyDays, boxAvailable, cableAvailable, chargerAvailable, headphonesAvailable,
  ]);

  useEffect(() => {
    if (!initialData || dataLoading) return;
    const productData = initialData?.data?.product
      ?? initialData?.product
      ?? initialData?.data
      ?? initialData;
    if (!productData || typeof productData !== "object") return;

    const productId = productData.id ?? productData.name ?? null;
    if (productId !== null && appliedProductId.current === productId) return;
    appliedProductId.current = productId;

    const baseUrl = api.defaults.baseURL?.replace("/api", "") || "";
    const toAbsoluteUrl = (raw: unknown) => {
      const path = typeof raw === "string"
        ? raw
        : String((raw as any)?.url ?? (raw as any)?.path ?? (raw as any)?.image_url ?? "");
      if (!path) return null;
      return path.startsWith("http") ? path : `${baseUrl}/storage/${path.replace(/^\/+/, "")}`;
    };

    setStoreId(String(productData.store_id ?? ""));
    setParentCategoryId(String(productData.parent_category_id ?? ""));
    setCategoryId(String(productData.category_id ?? ""));
    setBrandId(String(productData.brand_id ?? ""));
    setName(String(productData.name ?? ""));
    setDescription(String(productData.description ?? ""));
    setPrice(String(productData.price ?? ""));
    setCostPrice(String(productData.cost_price ?? ""));
    setStock(String(productData.stock ?? ""));
    setSku(String(productData.sku ?? ""));
    setBarcode(String(productData.barcode ?? ""));
    setInventoryUnits(normalizeInventoryUnits(productData.units ?? productData.inventory_units));

    const mainImageUrl = toAbsoluteUrl(productData.image);
    if (mainImageUrl) setMainImage({ uri: mainImageUrl, name: "image", type: "image/jpeg" });
    if (Array.isArray(productData.gallery)) {
      setGalleryImages(productData.gallery.flatMap((entry: unknown, i: number) => {
        const uri = toAbsoluteUrl(entry);
        return uri ? [{ uri, name: `existing-gallery-${i}.jpg`, type: "image/jpeg" }] : [];
      }));
    }

    const usedFlag = Number(productData.is_used) === 1 || productData.is_used === true;
    setIsUsed(usedFlag);

    const ud = productData.used_device_details ?? productData.usedDeviceDetails ??
      productData.used_device_detail ?? productData.usedDeviceDetail;

    setConditionGrade(String(ud?.device_condition ?? productData.condition_grade ?? ""));
    setBatteryHealth(String(ud?.battery_health ?? productData.battery_health ?? ""));
    setImei(String(ud?.imei ?? productData.imei ?? ""));
    setWarrantyDays(String(ud?.warranty_days ?? productData.warranty_days ?? ""));
    setBoxAvailable(Boolean(ud?.box_available ?? (Number(productData.box_available) === 1 || productData.box_available === true)));
    setCableAvailable(Boolean(ud?.cable_available ?? (Number(productData.cable_available) === 1 || productData.cable_available === true)));
    setChargerAvailable(Boolean(ud?.charger_available ?? (Number(productData.charger_available) === 1 || productData.charger_available === true)));
    setHeadphonesAvailable(Boolean(ud?.headphones_available ?? (Number(productData.headphones_available) === 1 || productData.headphones_available === true)));

    const hydratedSpecs = normalizeSpecifications(productData.specifications ?? productData.specs);
    if (hydratedSpecs.length > 0) setSpecifications(hydratedSpecs);
  }, [initialData, dataLoading]);

  useEffect(() => {
    if (parentCategoryId) {
      setSubcategories(categories.filter((c) => c.parent_id === Number(parentCategoryId)));
    } else {
      setSubcategories([]);
    }
  }, [parentCategoryId, categories]);

  const fetchData = useCallback(async () => {
    if (formDataCache && formDataCache.cacheKey === formCacheKey) {
      setStores(formDataCache.stores);
      setCategories(formDataCache.categories);
      setBrands(formDataCache.brands);
      setDataLoading(false);
      return;
    }

    formDataCache = null;
    try {
      const [storesRes, categoriesRes, brandsRes] = await Promise.all([
        api.get("/stores"), api.get("/categories"), api.get("/brands"),
      ]);
      const extractCollection = (raw: any, key: string): any[] => {
        const candidates = [
          raw?.data?.data,
          raw?.data?.[key],
          raw?.[key],
          raw?.data,
          raw,
        ];
        return candidates.find(Array.isArray) ?? [];
      };
      const loadedStores: Store[] = extractCollection(storesRes.data, "stores")
        .map((item) => ({ ...item, id: Number(item?.id), name: String(item?.name ?? item?.label ?? "").trim() }))
        .filter((item) => Number.isFinite(item.id) && item.name);
      const loadedCategories: Category[] = extractCollection(categoriesRes.data, "categories")
        .map((item) => ({
          ...item,
          id: Number(item?.id),
          name: String(item?.name ?? item?.label ?? "").trim(),
          parent_id: item?.parent_id == null ? undefined : Number(item.parent_id),
        }))
        .filter((item) => Number.isFinite(item.id) && item.name);
      const loadedBrands: Brand[] = extractCollection(brandsRes.data, "brands")
        .map((item) => ({ ...item, id: Number(item?.id), name: String(item?.name ?? item?.label ?? "").trim() }))
        .filter((item) => Number.isFinite(item.id) && item.name);

      if (loadedStores.length === 0) {
        throw new Error("No valid stores returned by the API");
      }
      formDataCache = { cacheKey: formCacheKey, stores: loadedStores, categories: loadedCategories, brands: loadedBrands };
      setStores(loadedStores);
      setCategories(loadedCategories);
      setBrands(loadedBrands);
    } catch {
      Alert.alert("Error", "Failed to load form data");
    } finally {
      setDataLoading(false);
    }
  }, [formCacheKey]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const setMainImageFromAsset = (asset: ImagePicker.ImagePickerAsset) => {
    setMainImage({ uri: asset.uri, name: asset.fileName ?? `main-${Date.now()}.jpg`, type: "image/jpeg", size: asset.fileSize });
  };

  const pickMainImageFromLibrary = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6 });
    if (!res.canceled) setMainImageFromAsset(res.assets[0]);
  };

  const pickMainImageFromCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) { Alert.alert("Permission required", "Camera permission is required to take a photo."); return; }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.6, cameraType: ImagePicker.CameraType.back });
    if (!res.canceled) setMainImageFromAsset(res.assets[0]);
  };

  const pickMainImage = () => {
    Alert.alert("Main Image", "Choose image source", [
      { text: "Take Photo", onPress: pickMainImageFromCamera },
      { text: "Choose from Gallery", onPress: pickMainImageFromLibrary },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const pickGalleryImages = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, quality: 0.6 });
    if (!res.canceled) {
      setGalleryImages((prev) => [
        ...prev,
        ...res.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `gallery-${Date.now()}-${i}.jpg`, type: "image/jpeg", size: a.fileSize })),
      ]);
    }
  };

  const removeGalleryImage = (index: number) => setGalleryImages((prev) => prev.filter((_, i) => i !== index));
  const addSpecification = () => setSpecifications((prev) => [...prev, { key: "", value: "" }]);
  const updateSpecification = (index: number, field: "key" | "value", value: string) => {
    setSpecifications((prev) => { const updated = [...prev]; updated[index][field] = value; return updated; });
  };
  const removeSpecification = (index: number) => setSpecifications((prev) => prev.filter((_, i) => i !== index));

  const addInventoryUnit = () => setInventoryUnits((prev) => [...prev, emptyUnit()]);
  const updateInventoryUnit = (index: number, field: keyof InventoryUnit, value: string) => {
    setInventoryUnits((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };
  const removeInventoryUnit = (index: number) => setInventoryUnits((prev) => prev.filter((_, i) => i !== index));

  const normalizedUnits = inventoryUnits
    .map((unit) => ({
      id: unit.id,
      imei1: unit.imei1.trim(),
      imei2: unit.imei2.trim(),
      serialNumber: unit.serialNumber.trim(),
      barcode: unit.barcode.trim(),
    }))
    .filter((unit) => unit.id || unit.imei1 || unit.imei2 || unit.serialNumber || unit.barcode);

  const submit = async () => {
    if (!storeId || !name || !price || (!usesUnitTracking && !stock)) {
      Alert.alert("Error", "Please fill required fields");
      return;
    }
    if (usesUnitTracking && normalizedUnits.length === 0) {
      Alert.alert("Missing units", "Add at least one inventory unit with IMEI or serial details.");
      return;
    }
    if (isPhoneLikeCategory(parentCategoryId) && normalizedUnits.some((unit) => !unit.imei1)) {
      Alert.alert("Missing IMEI", "IMEI 1 is required for each phone unit.");
      return;
    }
    if (isUsed && !conditionGrade) { Alert.alert("Missing info", "Please select a condition grade for used device."); return; }
    if (mainImage?.size && mainImage.size > MAX_IMAGE_SIZE_BYTES) { Alert.alert("Image too large", "Main image must be 4MB or less."); return; }
    const largeGalleryImage = galleryImages.find((img) => img.size && img.size > MAX_IMAGE_SIZE_BYTES);
    if (largeGalleryImage) { Alert.alert("Image too large", "Each gallery image must be 4MB or less."); return; }

    const fd = new FormData();
    fd.append("store_id", storeId);
    fd.append("name", name);
    fd.append("description", description);
    fd.append("price", price);
    if (costPrice) fd.append("cost_price", costPrice);
    fd.append("stock", usesUnitTracking ? String(normalizedUnits.length) : stock);
    fd.append("is_used", isUsed ? "1" : "0");
    if (sku) fd.append("sku", sku);
    if (barcode) fd.append("barcode", barcode);
    if (parentCategoryId) fd.append("parent_category_id", parentCategoryId);
    if (categoryId) fd.append("category_id", categoryId);
    if (brandId) fd.append("brand_id", brandId);

    normalizedUnits.forEach((unit, index) => {
      if (unit.id) fd.append(`inventory_units[${index}][id]`, unit.id);
      if (unit.imei1) fd.append(`inventory_units[${index}][imei_1]`, unit.imei1);
      if (unit.imei2) fd.append(`inventory_units[${index}][imei_2]`, unit.imei2);
      if (unit.serialNumber) fd.append(`inventory_units[${index}][serial_number]`, unit.serialNumber);
      if (unit.barcode) fd.append(`inventory_units[${index}][barcode]`, unit.barcode);
    });

    if (isUsed) {
      fd.append("used_device_details[device_condition]", conditionGrade);
      if (batteryHealth) fd.append("used_device_details[battery_health]", batteryHealth);
      if (imei) fd.append("used_device_details[imei]", imei);
      if (warrantyDays) fd.append("used_device_details[warranty_days]", warrantyDays);
      fd.append("used_device_details[box_available]", boxAvailable ? "1" : "0");
      fd.append("used_device_details[cable_available]", cableAvailable ? "1" : "0");
      fd.append("used_device_details[charger_available]", chargerAvailable ? "1" : "0");
      fd.append("used_device_details[headphones_available]", headphonesAvailable ? "1" : "0");
    }

    if (mainImage) fd.append("image", mainImage as any);
    galleryImages.forEach((img) => fd.append("gallery[]", img as any));
    specifications.forEach((s) => {
      if (s.key && s.value) { fd.append("specs_keys[]", s.key); fd.append("specs_values[]", s.value); }
    });

    await onSubmit(fd);
  };

  const renderDropdown = ({
    label, value, placeholder, options, onSelect, showModal, setShowModal, disabled = false,
  }: {
    label: string; value: string; placeholder: string;
    options: { label: string; value: string }[];
    onSelect: (val: string) => void;
    showModal: boolean; setShowModal: (v: boolean) => void; disabled?: boolean;
  }) => {
    const selectedLabel = options.find((o) => o.value === value)?.label || "";

    return (
      <>
        <Pressable
          style={[styles.iosDropdownButton, disabled && styles.iosDropdownDisabled]}
          onPress={() => !disabled && setShowModal(true)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityState={{ disabled, expanded: showModal }}
        >
          <Text style={[styles.iosDropdownText, !value && styles.placeholderText]}>
            {selectedLabel || placeholder}
          </Text>
          <Ionicons name="chevron-down" size={18} color="#6b7280" />
        </Pressable>
        <Modal visible={showModal} transparent animationType="fade" onRequestClose={() => setShowModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowModal(false)}>
            <View style={styles.dropdownModal}>
              <Text style={styles.dropdownTitle}>{label}</Text>
              <ScrollView keyboardShouldPersistTaps="handled">
                {options.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.dropdownItem, value === opt.value && styles.dropdownItemSelected]}
                    onPress={() => { onSelect(opt.value); setShowModal(false); }}
                  >
                    <Text style={[styles.dropdownItemText, value === opt.value && styles.dropdownItemTextSelected]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </Pressable>
        </Modal>
      </>
    );
  };

  if (dataLoading) {
    return <View style={styles.centered}><ActivityIndicator size="large" /></View>;
  }

  const parentCategories = categories.filter((cat) => !cat.parent_id);
  const conditionOptions = [
    { label: "A+ (Like New)", value: "A+" },
    { label: "A (Excellent)", value: "A" },
    { label: "B (Good)", value: "B" },
    { label: "C (Fair)", value: "C" },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={insets.top + 20}
    >
      <ScrollView
        style={[styles.scrollContent, { paddingTop: paddingTop + 4 }]}
        contentContainerStyle={{ paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={18} color="#111" />
          <Text style={styles.backText}>Back</Text>
        </Pressable>

        <Text style={styles.title}>{mode === "create" ? "Add Product" : "Edit Product"}</Text>

        <View style={styles.field}>
          <Text style={styles.label}>Store *</Text>
          {renderDropdown({
            label: "Select Store", value: storeId, placeholder: "Select Store",
            options: stores.map((s) => ({ label: s.name, value: String(s.id) })),
            onSelect: setStoreId, showModal: showStoreModal, setShowModal: setShowStoreModal,
          })}
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.label}>Used Device</Text>
          <Switch value={isUsed} onValueChange={setIsUsed} />
        </View>

        {isUsed && (
          <View style={styles.usedCard}>
            <Text style={styles.usedTitle}>Used Device Details</Text>

            <View style={styles.field}>
              <Text style={styles.label}>Condition</Text>
              {renderDropdown({
                label: "Select Condition Grade", value: conditionGrade, placeholder: "Select condition grade",
                options: conditionOptions, onSelect: setConditionGrade,
                showModal: showConditionModal, setShowModal: setShowConditionModal,
              })}
            </View>

            <TextInput style={styles.input} placeholderTextColor={placeholderTextColor}
              placeholder="Battery Health (%)" keyboardType="number-pad" value={batteryHealth} onChangeText={setBatteryHealth} />
            <TextInput style={styles.input} placeholderTextColor={placeholderTextColor}
              placeholder="Used Device IMEI" maxLength={20} value={imei} onChangeText={setImei} />
            <TextInput style={styles.input} placeholderTextColor={placeholderTextColor}
              placeholder="Warranty (days)" keyboardType="number-pad" value={warrantyDays} onChangeText={setWarrantyDays} />

            <Text style={styles.subTitle}>Included Accessories</Text>
            {[
              { label: "Box", value: boxAvailable, setter: setBoxAvailable },
              { label: "Charger", value: chargerAvailable, setter: setChargerAvailable },
              { label: "Cable", value: cableAvailable, setter: setCableAvailable },
              { label: "Headphones", value: headphonesAvailable, setter: setHeadphonesAvailable },
            ].map(({ label, value, setter }) => (
              <View key={label} style={styles.accessoryRow}>
                <Text style={styles.accessoryLabel}>{label}</Text>
                <Switch value={value} onValueChange={setter} />
              </View>
            ))}
          </View>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>Main Category *</Text>
          {renderDropdown({
            label: "Select Main Category", value: parentCategoryId, placeholder: "Select Main Category",
            options: parentCategories.map((c) => ({ label: c.name, value: String(c.id) })),
            onSelect: (val) => { setParentCategoryId(val); setCategoryId(""); },
            showModal: showMainCategoryModal, setShowModal: setShowMainCategoryModal,
          })}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Subcategory</Text>
          {renderDropdown({
            label: "Select Subcategory", value: categoryId, placeholder: "Select Subcategory",
            options: subcategories.map((c) => ({ label: c.name, value: String(c.id) })),
            onSelect: setCategoryId, showModal: showSubcategoryModal, setShowModal: setShowSubcategoryModal,
            disabled: subcategories.length === 0,
          })}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Brand</Text>
          {renderDropdown({
            label: "Select Brand", value: brandId, placeholder: "Select Brand",
            options: brands.map((b) => ({ label: b.name, value: String(b.id) })),
            onSelect: setBrandId, showModal: showBrandModal, setShowModal: setShowBrandModal,
          })}
        </View>

        <TextInput style={styles.input} placeholderTextColor={placeholderTextColor}
          placeholder="Product Name *" value={name} onChangeText={setName} />

        <TextInput style={[styles.input, styles.textArea]} placeholderTextColor={placeholderTextColor}
          placeholder="Description" value={description} onChangeText={setDescription}
          multiline numberOfLines={6} textAlignVertical="top" />

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.label}>Price (KD) *</Text>
            <TextInput style={styles.input} placeholderTextColor={placeholderTextColor}
              placeholder="0.00" keyboardType="decimal-pad" value={price} onChangeText={setPrice} />
          </View>
          <View style={styles.halfField}>
            <Text style={styles.label}>Cost Price (KD)</Text>
            <TextInput style={styles.input} placeholderTextColor={placeholderTextColor}
              placeholder="0.00" keyboardType="decimal-pad" value={costPrice} onChangeText={setCostPrice} />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>SKU</Text>
          <TextInput style={styles.input} placeholderTextColor={placeholderTextColor}
            placeholder="e.g., LSQ-WATCH-001" value={sku} onChangeText={setSku} autoCapitalize="characters" />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Barcode</Text>
          <View style={styles.barcodeRow}>
            <TextInput
              ref={barcodeInputRef}
              style={styles.barcodeInput}
              placeholderTextColor={placeholderTextColor}
              placeholder="Enter or scan"
              value={barcode}
              onChangeText={setBarcode}
              autoCapitalize="characters"
            />
            <Pressable
              style={styles.scanBtn}
              onPress={() => {
                clearScannedBarcode();
                router.push({ pathname: "/modal", params: { returnTo: "back" } });
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ionicons name="barcode-outline" size={18} color="#fff" />
                <Text style={styles.scanText}>Scan</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {usesUnitTracking && (
          <View style={styles.unitsCard}>
            <View style={styles.unitsHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>Inventory Units</Text>
                <Text style={styles.helperText}>
                  Add per-device IMEI and serial details for the mobile app.
                </Text>
              </View>
              <Pressable style={styles.addUnitBtn} onPress={addInventoryUnit}>
                <Text style={styles.addUnitText}>+ Add Unit</Text>
              </Pressable>
            </View>

            {normalizedUnits.length === 0 && inventoryUnits.length === 0 && (
              <Text style={styles.emptyUnitsText}>No units added yet.</Text>
            )}

            {inventoryUnits.map((unit, index) => (
              <View key={unit.id ?? `unit-${index}`} style={styles.unitCard}>
                <View style={styles.unitHeader}>
                  <Text style={styles.unitTitle}>Unit {index + 1}</Text>
                  <Pressable style={styles.unitRemoveBtn} onPress={() => removeInventoryUnit(index)}>
                    <Text style={styles.unitRemoveText}>Remove</Text>
                  </Pressable>
                </View>

                <TextInput
                  style={styles.input}
                  placeholderTextColor={placeholderTextColor}
                  placeholder="IMEI 1"
                  value={unit.imei1}
                  onChangeText={(value) => updateInventoryUnit(index, "imei1", value)}
                  keyboardType="number-pad"
                />
                <TextInput
                  style={styles.input}
                  placeholderTextColor={placeholderTextColor}
                  placeholder="IMEI 2"
                  value={unit.imei2}
                  onChangeText={(value) => updateInventoryUnit(index, "imei2", value)}
                  keyboardType="number-pad"
                />
                <TextInput
                  style={styles.input}
                  placeholderTextColor={placeholderTextColor}
                  placeholder="Serial Number"
                  value={unit.serialNumber}
                  onChangeText={(value) => updateInventoryUnit(index, "serialNumber", value)}
                />
                <TextInput
                  style={[styles.input, styles.inputNoMargin]}
                  placeholderTextColor={placeholderTextColor}
                  placeholder="Unit Barcode"
                  value={unit.barcode}
                  onChangeText={(value) => updateInventoryUnit(index, "barcode", value)}
                  autoCapitalize="characters"
                />
              </View>
            ))}
          </View>
        )}

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.label}>Stock *</Text>
            <TextInput
              style={[styles.input, usesUnitTracking && styles.inputDisabled]}
              placeholderTextColor={placeholderTextColor}
              placeholder="0"
              keyboardType="number-pad"
              value={usesUnitTracking ? String(normalizedUnits.length) : stock}
              onChangeText={setStock}
              editable={!usesUnitTracking}
            />
            {usesUnitTracking && (
              <Text style={styles.helperText}>Stock is calculated from the number of inventory units.</Text>
            )}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Main Image</Text>
          {mainImage && <Image source={{ uri: mainImage.uri }} style={styles.mainImagePreview} />}
          <Pressable style={styles.imageBtn} onPress={pickMainImage}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="image-outline" size={18} color="#374151" />
              <Text style={styles.imageBtnText}>{mainImage ? "Change Image" : "Pick Image"}</Text>
            </View>
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Gallery Images</Text>
          <Pressable style={styles.imageBtn} onPress={pickGalleryImages}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="image-outline" size={18} color="#374151" />
              <Text style={styles.imageBtnText}>Add Gallery Images</Text>
            </View>
          </Pressable>
          {galleryImages.length > 0 && (
            <View style={styles.galleryGrid}>
              {galleryImages.map((img, index) => (
                <View key={index} style={styles.galleryItem}>
                  <Image source={{ uri: img.uri }} style={styles.galleryImage} resizeMethod="resize" resizeMode="cover" />
                  <Pressable style={styles.removeBtn} onPress={() => removeGalleryImage(index)}>
                    <Text style={styles.removeBtnText}>×</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.sectionTitle}>Specifications</Text>
          {specifications.map((spec, index) => (
            <View key={index} style={styles.specRow}>
              <TextInput style={styles.specInput} placeholderTextColor={placeholderTextColor}
                placeholder="Spec name" value={spec.key} onChangeText={(val) => updateSpecification(index, "key", val)} />
              <TextInput style={styles.specInput} placeholderTextColor={placeholderTextColor}
                placeholder="Spec value" value={spec.value} onChangeText={(val) => updateSpecification(index, "value", val)} />
              <Pressable style={styles.removeSpecBtn} onPress={() => removeSpecification(index)}>
                <Text style={styles.removeBtnText}>×</Text>
              </Pressable>
            </View>
          ))}
          <Pressable style={styles.addSpecBtn} onPress={addSpecification}>
            <Text style={styles.addSpecText}>+ Add Specification</Text>
          </Pressable>
        </View>

        <Pressable style={[styles.submitBtn, loading && styles.disabled]} onPress={submit} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : (
            <Text style={styles.submitText}>{mode === "create" ? "Save Product" : "Update Product"}</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  scrollContent: { padding: 16 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  title: { fontSize: 24, fontWeight: "700", marginBottom: 16, color: "#111" },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginBottom: 14,
  },
  backText: { marginLeft: 2, fontSize: 16, color: "#111", fontWeight: "600" },
  field: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 6, color: "#374151" },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "#fff",
    marginBottom: 12,
  },
  inputNoMargin: { marginBottom: 0 },
  inputDisabled: { backgroundColor: "#f3f4f6", color: "#6b7280" },
  textArea: { height: 120, paddingTop: 12 },
  placeholderText: { color: "#9ca3af" },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  picker: { height: 50 },
  iosDropdownButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: "#fff",
  },
  iosDropdownText: { fontSize: 16, color: "#111827" },
  iosDropdownDisabled: { opacity: 0.6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  dropdownModal: {
    width: "100%",
    maxHeight: "70%",
    backgroundColor: "#fff",
    borderRadius: 12,
    overflow: "hidden",
  },
  dropdownTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  dropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  dropdownItemSelected: { backgroundColor: "#eff6ff" },
  dropdownItemText: { fontSize: 16, color: "#111827" },
  dropdownItemTextSelected: { color: "#2563eb", fontWeight: "600" },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    marginBottom: 12,
  },
  row: { flexDirection: "row", gap: 12, marginBottom: 16 },
  halfField: { flex: 1 },
  barcodeRow: { flexDirection: "row", gap: 8 },
  barcodeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "#fff",
  },
  scanBtn: {
    backgroundColor: "#111",
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
  },
  scanText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  imageBtn: {
    backgroundColor: "#f3f4f6",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderStyle: "dashed",
  },
  imageBtnText: { color: "#374151", fontWeight: "600", fontSize: 15 },
  mainImagePreview: {
    width: "100%",
    height: 200,
    borderRadius: 8,
    marginBottom: 12,
    resizeMode: "cover",
  },
  galleryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  galleryItem: { width: "48%", aspectRatio: 1, position: "relative" },
  galleryImage: { width: "100%", height: "100%", borderRadius: 8 },
  removeBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: "#ef4444",
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  removeBtnText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    lineHeight: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
    color: "#111",
  },
  helperText: {
    fontSize: 13,
    color: "#6b7280",
    lineHeight: 18,
  },
  unitsCard: {
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  unitsHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  addUnitBtn: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addUnitText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  emptyUnitsText: { color: "#6b7280", fontSize: 14 },
  unitCard: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  unitHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  unitTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
  unitRemoveBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#fee2e2",
  },
  unitRemoveText: { color: "#b91c1c", fontWeight: "700", fontSize: 12 },
  specRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
    alignItems: "center",
  },
  specInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: "#111827",
    backgroundColor: "#fff",
  },
  removeSpecBtn: {
    backgroundColor: "#ef4444",
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  addSpecBtn: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderStyle: "dashed",
    alignItems: "center",
    marginTop: 8,
  },
  addSpecText: { color: "#6b7280", fontSize: 14, fontWeight: "600" },
  submitBtn: {
    backgroundColor: "#111",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
  },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  disabled: { opacity: 0.6 },
  usedCard: {
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  usedTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
    color: "#111",
  },
  subTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginTop: 8,
    marginBottom: 8,
  },
  accessoryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  accessoryLabel: { fontSize: 14, color: "#374151" },
});
